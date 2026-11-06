# macOS setup for local deploy

The only requirement is Docker. No Node, no Supabase CLI.

## 1. Install Docker Desktop
Option A, Homebrew (recommended):
```bash
# install Homebrew first if needed: https://brew.sh
brew install --cask docker
```
Option B: download the installer from https://www.docker.com/products/docker-desktop
and pick the build for your chip (Apple Silicon = "Apple chip", older Macs = "Intel chip").
Check with `uname -m`: `arm64` = Apple Silicon, `x86_64` = Intel.

## 2. Start Docker
Open **Docker Desktop** from Applications and accept the prompts (it asks for
your password once). Wait until the whale icon in the menu bar says it is running.

```bash
docker --version          # should print a version
docker compose version    # Compose v2 is bundled with Docker Desktop
docker run --rm hello-world   # optional end-to-end check
```

## 3. Get the repo and run
```bash
git clone <repo-url> WeddingSite && cd WeddingSite
docker compose up -d
```
- Site: http://localhost:8080
- DB UI (Adminer): http://localhost:8081

First run downloads the images (~300 MB) and takes a minute. Apple Silicon is
fine: all images used (postgres, postgrest, nginx, adminer) have arm64 builds.

## macOS gotchas
- **Port already in use:** AirPlay Receiver can take port 5000/7000, not ours,
  but something else may hold 8080/8081/54322. Check with `lsof -i :8080`, or
  change the left side of `ports:` in `docker-compose.yml`.
- **`docker: command not found` after install:** Docker Desktop is not running
  yet, or open a new terminal so the PATH refreshes.
- **Slow or high memory use:** Docker Desktop -> Settings -> Resources, lower
  CPUs/memory (2 CPUs / 2 GB is plenty for this stack).
- **Lightweight alternative:** [OrbStack](https://orbstack.dev) (`brew install --cask orbstack`)
  or Colima (`brew install colima docker docker-compose && colima start`)
  work with the same `docker compose` commands.
- **Optional terminal DB client:** `brew install libpq` (psql) or `brew install pgcli`,
  then `psql postgresql://postgres:postgres@localhost:54322/postgres`.

Everything else (commands, migrations, troubleshooting) is in `SKILL.md`.
