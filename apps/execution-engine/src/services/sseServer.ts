import { and, db, eq, workflowExecutionTable } from "@nodebase/db";
import { verifyJWT } from "@nodebase/shared/utils";

type HandleUserAuth = {
	req: Bun.BunRequest<"/updates/:executionId">;
	executionId: string;
};

const authenticateUser = async ({
	req,
}: HandleUserAuth): Promise<string | Response> => {
	try {
		const token = req.cookies.get("auth_token");

		if (!token) return new Response("Invalid token", { status: 401 });

		const decoded = await verifyJWT(token);
		return decoded.userId;
	} catch (e: unknown) {
		if (e instanceof Error) {
			return new Response(e.message || "internal server error", {
				status: 401,
			});
		}
	}
	return new Response("failed to authenticate user", { status: 401 });
};

const checkWorkflowStatus = async (executionId: string, userId: string) => {
	try {
		const userWorkflowExecution =
			await db.query.workflowExecutionTable.findFirst({
				columns: { id: true },
				where: and(
					eq(workflowExecutionTable.id, executionId),
					eq(workflowExecutionTable.userId, userId),
				),
			});

		if (!userWorkflowExecution) {
			return new Response("Workflow not found", { status: 404 });
		}
	} catch (_e: unknown) {
		return new Response("invalid executionId", { status: 400 });
	}
};

export const sseClients = new Map<
	string,
	Bun.ReadableStreamController<unknown>
>();
export const eventBuffers = new Map<string, string[]>();

const clientUrl = new URL(process.env.CLIENT_URL ?? "http://localhost:5173");
const clientOrigin = clientUrl.origin;
const allowSameOrigin = process.env.SSE_ALLOW_SAME_ORIGIN === "true";

const corsHeaders: Record<string, string> = {
	"Access-Control-Allow-Origin": clientOrigin,
	"Access-Control-Allow-Credentials": "true",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers":
		"Accept, Content-Type, Last-Event-ID, Cache-Control",
	Vary: "Origin",
};

const withCors = (response: Response) => {
	for (const [name, value] of Object.entries(corsHeaders)) {
		response.headers.set(name, value);
	}
	return response;
};

Bun.serve({
	port: process.env.SSE_SERVER_PORT,

	routes: {
		"/updates/:executionId": {
			OPTIONS: (req) => {
				const origin = req.headers.get("origin");

				if (origin !== clientOrigin) {
					return new Response("Forbidden", { status: 403 });
				}

				return new Response(null, { status: 204, headers: corsHeaders });
			},

			GET: async (req, server) => {
				const origin = req.headers.get("origin");
				const sameOriginRequest =
					allowSameOrigin &&
					origin === null &&
					req.headers.get("host") === clientUrl.host;

				if (origin !== clientOrigin && !sameOriginRequest) {
					return new Response("Forbidden", { status: 403 });
				}

				const executionId = req.params.executionId;

				const authResult = await authenticateUser({
					req,
					executionId,
				});
				if (authResult instanceof Response) return withCors(authResult);

				const workflowResponse = await checkWorkflowStatus(
					executionId,
					authResult,
				);

				if (workflowResponse instanceof Response)
					return withCors(workflowResponse);

				const stream = new ReadableStream({
					start(controller) {
						const pendingUpdates = eventBuffers.get(executionId) ?? [];
						for (const update of pendingUpdates) {
							controller.enqueue(update);
						}

						sseClients.set(executionId, controller);

						controller.enqueue(
							`data: ${JSON.stringify({
								type: "connected",
							})}\n\n`,
						);
					},

					cancel() {
						sseClients.delete(executionId);
					},
				});

				server.timeout(req, 0);

				return new Response(stream, {
					headers: {
						...corsHeaders,
						"Content-Type": "text/event-stream; charset=utf-8",
						"Cache-Control": "no-cache, no-transform",
						Connection: "keep-alive",
					},
				});
			},
		},
	},
});
