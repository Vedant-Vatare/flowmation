import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { getAccount, updateAccount } from "@/apis/account";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/utils/error";

export function LocalAccountSettings() {
	const client = useQueryClient();
	const account = useQuery({
		queryKey: ["account"],
		queryFn: getAccount,
		staleTime: 60_000,
	});
	const [editing, setEditing] = useState(false);
	const [name, setName] = useState("");
	const save = useMutation({
		mutationFn: updateAccount,
		onSuccess: async () => {
			await Promise.all([
				client.invalidateQueries({ queryKey: ["account"] }),
				client.invalidateQueries({ queryKey: ["current-user"] }),
			]);
			setEditing(false);
			toast.success("Name updated");
		},
	});

	if (account.isPending)
		return (
			<output className="settings-form block text-sm">Loading account…</output>
		);
	if (account.isError)
		return (
			<div className="settings-form">
				<p className="text-sm text-destructive" role="alert">
					{getErrorMessage(account.error, "Could not load your account.")}
				</p>
				<Button
					className="mt-4"
					variant="outline"
					onClick={() => void account.refetch()}
				>
					Try again
				</Button>
			</div>
		);

	return (
		<section className="settings-form" aria-label="Account details">
			<div className="settings-row settings-value-row">
				<span className="text-sm font-medium">Name</span>
				<div className="flex min-w-0 items-center justify-end gap-3">
					<p className="min-w-0 wrap-break-word text-right text-sm">
						{account.data.name}
					</p>
					<Dialog
						open={editing}
						onOpenChange={(open) => {
							if (save.isPending) return;
							if (open) {
								setName(account.data.name);
								save.reset();
							}
							setEditing(open);
						}}
					>
						<DialogTrigger asChild>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								aria-label="Edit name"
							>
								<Pencil
									className="size-3.5 text-muted-foreground"
									aria-hidden="true"
								/>
							</Button>
						</DialogTrigger>
						<DialogContent
							aria-describedby={undefined}
							showCloseButton={!save.isPending}
						>
							<DialogHeader>
								<DialogTitle>Edit name</DialogTitle>
							</DialogHeader>
							<form
								className="grid gap-4"
								onSubmit={(event) => {
									event.preventDefault();
									if (
										!save.isPending &&
										name.trim() &&
										name.trim() !== account.data.name
									)
										save.mutate(name.trim());
								}}
							>
								<div className="grid gap-2">
									<Label htmlFor="local-display-name">Name</Label>
									<Input
										id="local-display-name"
										name="name"
										autoComplete="name"
										maxLength={255}
										required
										disabled={save.isPending}
										value={name}
										onChange={(event) => setName(event.target.value)}
									/>
								</div>
								{save.isError && (
									<p role="alert" className="text-sm text-destructive">
										{getErrorMessage(save.error)}
									</p>
								)}
								<DialogFooter>
									<Button
										type="button"
										variant="outline"
										disabled={save.isPending}
										onClick={() => setEditing(false)}
									>
										Cancel
									</Button>
									<Button
										type="submit"
										variant="primary"
										disabled={
											save.isPending ||
											!name.trim() ||
											name.trim() === account.data.name
										}
									>
										{save.isPending ? "Saving…" : "Save"}
									</Button>
								</DialogFooter>
							</form>
						</DialogContent>
					</Dialog>
				</div>
			</div>
			<div className="settings-row settings-value-row">
				<span className="text-sm font-medium">Username</span>
				<p className="min-w-0 wrap-break-word text-right text-sm">
					{account.data.username}
				</p>
			</div>
		</section>
	);
}
