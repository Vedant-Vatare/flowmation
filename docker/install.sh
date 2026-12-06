#!/bin/sh
set -eu

install_flowmation() {
    release_tag='@FLOWMATION_RELEASE_TAG@'
    release_url="https://github.com/Vedant-Vatare/flowmation/releases/download/$release_tag"

    case "$release_tag" in
        v[0-9]*) ;;
        *) printf '%s\n' 'Run the installer from a published Flowmation release.' >&2; exit 1 ;;
    esac

    if ! docker compose version >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
        printf '%s\n' 'Start Docker and make sure Docker Compose is available, then run this command again.' >&2
        exit 1
    fi

    mkdir -p flowmation
    cd flowmation

    if [ -f compose.yaml ] && [ -f .env ]; then
        printf '%s\n' 'Using existing Flowmation configuration.'
    elif [ -e compose.yaml ] || [ -e .env ]; then
        printf '%s\n' 'Found only one of compose.yaml and .env. Restore the matching file before continuing.' >&2
        exit 1
    else
        if ! command -v openssl >/dev/null 2>&1; then
            printf '%s\n' 'Install OpenSSL to generate the Flowmation secrets, then run this command again.' >&2
            exit 1
        fi

        (
            umask 077
            temp_dir=$(mktemp -d .flowmation-install.XXXXXX)
            trap 'rm -f "$temp_dir/compose.yaml" "$temp_dir/.env"; rmdir "$temp_dir"' 0
            curl -fsSL "$release_url/compose.self-host.yaml" -o "$temp_dir/compose.yaml"
            db_password=$(openssl rand -hex 32)
            jwt_secret=$(openssl rand -hex 32)
            encryption_key=$(openssl rand -hex 32)

            cat > "$temp_dir/.env" <<EOF
FLOWMATION_DB_PASSWORD=$db_password
FLOWMATION_JWT_SECRET=$jwt_secret
FLOWMATION_ENCRYPTION_KEY=$encryption_key
FLOWMATION_IMAGE_TAG=$release_tag
FLOWMATION_PORT=7654
EOF

            mv -n "$temp_dir/.env" .env
            mv -n "$temp_dir/compose.yaml" compose.yaml
        )
    fi

    docker compose pull
    docker compose up --wait --wait-timeout 180

    printf '\nFlowmation is running in %s.\n' "$PWD"
    if ( : </dev/tty ) 2>/dev/null; then
        # Git Bash may need a Windows console adapter for Docker's interactive prompt.
        case "$(uname -s)" in
            MINGW*|MSYS*)
                if command -v winpty >/dev/null 2>&1; then
                    set -- winpty docker
                else
                    set -- docker
                fi
                ;;
            *) set -- docker ;;
        esac
        if "$@" compose exec api node apps/server/dist/scripts/local-account.js setup </dev/tty >/dev/tty; then
            return
        fi
    fi

    printf '%s\n' \
        'From the Flowmation directory, run this in an interactive terminal to set up your login:' \
        '  docker compose exec api node apps/server/dist/scripts/local-account.js setup'
}

install_flowmation
