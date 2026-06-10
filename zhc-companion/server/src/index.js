import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { extname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const WORKSPACE_ROOT = resolve(process.env.ZHC_WORKSPACE_ROOT ?? "D:\\zhc");
const PORT = Number(process.env.PORT ?? 4788);
const MAX_TEXT_FILE_BYTES = 512 * 1024;

const IGNORED_DIRS = new Set([
  ".git",
  ".venv",
  "node_modules",
  "__pycache__",
  ".expo",
  ".next",
  "dist",
  "build",
  "coverage",
]);

const TEXT_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".json",
  ".md",
  ".txt",
  ".py",
  ".yaml",
  ".yml",
  ".toml",
  ".css",
  ".html",
  ".env",
  ".mjs",
  ".cjs",
]);

function json(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "content-type": "application/json; charset=utf-8",
  });
  res.end(body);
}

function text(res, statusCode, body, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, {
    "access-control-allow-origin": "*",
    "content-type": contentType,
  });
  res.end(body);
}

function isInsideWorkspace(path) {
  const rel = relative(WORKSPACE_ROOT, path);
  return rel === "" || (!rel.startsWith("..") && !resolve(rel).startsWith("\\\\"));
}

function resolveWorkspacePath(...parts) {
  const target = resolve(WORKSPACE_ROOT, ...parts);
  if (!isInsideWorkspace(target)) {
    throw Object.assign(new Error("Path escapes workspace root"), { statusCode: 400 });
  }
  return target;
}

function projectIdFromName(name) {
  return name.replace(/[^a-zA-Z0-9_.-]/g, "-");
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function getProjectSummary(entry) {
  const fullPath = join(WORKSPACE_ROOT, entry.name);
  const children = await readdir(fullPath, { withFileTypes: true }).catch(() => []);
  const childNames = new Set(children.map((child) => child.name));
  const packageJsonPath = join(fullPath, "package.json");
  const requirementsPath = join(fullPath, "requirements.txt");
  const readmePath = join(fullPath, "README.md");

  let packageInfo = null;
  if (await exists(packageJsonPath)) {
    try {
      packageInfo = JSON.parse(await readFile(packageJsonPath, "utf8"));
    } catch {
      packageInfo = null;
    }
  }

  const tags = [];
  if (childNames.has("package.json")) tags.push("node");
  if (childNames.has("requirements.txt") || children.some((child) => child.name.endsWith(".py"))) tags.push("python");
  if (childNames.has("pages")) tags.push("app");
  if (childNames.has("services")) tags.push("service");
  if (childNames.has("checkpoints")) tags.push("ml");

  return {
    id: projectIdFromName(entry.name),
    name: entry.name,
    path: fullPath,
    fileUrl: pathToFileURL(fullPath).href,
    tags,
    scripts: packageInfo?.scripts ?? {},
    hasReadme: await exists(readmePath),
    hasRequirements: await exists(requirementsPath),
    updatedAt: (await stat(fullPath)).mtime.toISOString(),
  };
}

async function listProjects() {
  const entries = await readdir(WORKSPACE_ROOT, { withFileTypes: true });
  const dirs = entries.filter((entry) => entry.isDirectory() && !IGNORED_DIRS.has(entry.name));
  const projects = await Promise.all(dirs.map(getProjectSummary));
  return projects.sort((a, b) => a.name.localeCompare(b.name));
}

async function getProjectById(id) {
  const projects = await listProjects();
  return projects.find((project) => project.id === id || project.name === id);
}

async function listTree(projectId, relPath = "") {
  const project = await getProjectById(projectId);
  if (!project) throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  const dir = resolveWorkspacePath(project.name, relPath);
  const entries = await readdir(dir, { withFileTypes: true });
  const items = await Promise.all(
    entries
      .filter((entry) => !IGNORED_DIRS.has(entry.name))
      .map(async (entry) => {
        const fullPath = join(dir, entry.name);
        const info = await stat(fullPath);
        const nextRel = relative(join(WORKSPACE_ROOT, project.name), fullPath).split(sep).join("/");
        return {
          name: entry.name,
          path: nextRel,
          type: entry.isDirectory() ? "directory" : "file",
          size: entry.isFile() ? info.size : null,
          updatedAt: info.mtime.toISOString(),
          previewable: entry.isFile() && TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase()) && info.size <= MAX_TEXT_FILE_BYTES,
        };
      }),
  );
  return {
    project,
    path: relPath,
    items: items.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    }),
  };
}

async function readProjectFile(projectId, relPath) {
  const project = await getProjectById(projectId);
  if (!project) throw Object.assign(new Error("Project not found"), { statusCode: 404 });
  const file = resolveWorkspacePath(project.name, relPath);
  const info = await stat(file);
  if (!info.isFile()) throw Object.assign(new Error("Not a file"), { statusCode: 400 });
  if (info.size > MAX_TEXT_FILE_BYTES) {
    throw Object.assign(new Error("File is too large to preview"), { statusCode: 413 });
  }
  return {
    project,
    path: relPath,
    size: info.size,
    updatedAt: info.mtime.toISOString(),
    content: await readFile(file, "utf8"),
  };
}

async function walkFiles(root, maxFiles = 600) {
  const files = [];
  async function walk(dir) {
    if (files.length >= maxFiles) return;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (files.length >= maxFiles) return;
      if (IGNORED_DIRS.has(entry.name)) continue;
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (TEXT_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        files.push(fullPath);
      }
    }
  }
  await walk(root);
  return files;
}

function routeFromMatch(project, file, method, route, sourceLine) {
  const rel = relative(join(WORKSPACE_ROOT, project.name), file).split(sep).join("/");
  return {
    id: `${project.id}:${rel}:${method}:${route}`,
    projectId: project.id,
    projectName: project.name,
    method: method.toUpperCase(),
    route,
    source: rel,
    sourceLine: sourceLine.trim(),
    callableUrl: route.startsWith("http") ? route : `http://localhost:${project.name === "quant-system" ? "8501" : "3000"}${route.startsWith("/") ? route : `/${route}`}`,
  };
}

async function scanApis() {
  const projects = await listProjects();
  const apis = [];
  for (const project of projects) {
    const root = join(WORKSPACE_ROOT, project.name);
    const files = await walkFiles(root);
    for (const file of files) {
      const content = await readFile(file, "utf8").catch(() => "");
      const lines = content.split(/\r?\n/);
      for (const line of lines) {
        const patterns = [
          /@\w+\.route\(["'`]([^"'`]+)["'`](?:,\s*methods=\[([^\]]+)\])?/i,
          /@\w+\.(get|post|put|delete|patch)\(["'`]([^"'`]+)["'`]\)/i,
          /\b(?:app|router)\.(get|post|put|delete|patch)\(["'`]([^"'`]+)["'`]/i,
          /\bfetch\(["'`](https?:\/\/[^"'`]+)["'`]/i,
        ];
        const flask = line.match(patterns[0]);
        if (flask) {
          const methods = flask[2]?.match(/GET|POST|PUT|DELETE|PATCH/gi) ?? ["GET"];
          for (const method of methods) apis.push(routeFromMatch(project, file, method, flask[1], line));
          continue;
        }
        const fastApi = line.match(patterns[1]);
        if (fastApi) {
          apis.push(routeFromMatch(project, file, fastApi[1], fastApi[2], line));
          continue;
        }
        const express = line.match(patterns[2]);
        if (express) {
          apis.push(routeFromMatch(project, file, express[1], express[2], line));
          continue;
        }
        const fetchUrl = line.match(patterns[3]);
        if (fetchUrl) {
          apis.push(routeFromMatch(project, file, "GET", fetchUrl[1], line));
        }
      }
    }
  }
  return apis;
}

async function recentChanges() {
  const projects = await listProjects();
  const files = [];
  for (const project of projects) {
    const root = join(WORKSPACE_ROOT, project.name);
    const projectFiles = await walkFiles(root, 250);
    for (const file of projectFiles) {
      const info = await stat(file).catch(() => null);
      if (!info) continue;
      files.push({
        projectId: project.id,
        projectName: project.name,
        path: relative(root, file).split(sep).join("/"),
        updatedAt: info.mtime.toISOString(),
        size: info.size,
      });
    }
  }
  return files.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, 40);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return null;
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function proxyRequest(req) {
  const body = await readBody(req);
  if (!body?.url) throw Object.assign(new Error("Missing url"), { statusCode: 400 });
  const method = body.method ?? "GET";
  const startedAt = Date.now();
  const response = await fetch(body.url, {
    method,
    headers: body.headers ?? {},
    body: method.toUpperCase() === "GET" ? undefined : body.body,
  });
  const responseText = await response.text();
  return {
    status: response.status,
    statusText: response.statusText,
    durationMs: Date.now() - startedAt,
    headers: Object.fromEntries(response.headers.entries()),
    body: responseText.slice(0, 20000),
    truncated: responseText.length > 20000,
  };
}

async function handle(req, res) {
  if (req.method === "OPTIONS") return json(res, 200, { ok: true });
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  try {
    if (url.pathname === "/health") return json(res, 200, { ok: true, root: WORKSPACE_ROOT });
    if (url.pathname === "/projects") return json(res, 200, { projects: await listProjects() });
    if (url.pathname === "/tree") return json(res, 200, await listTree(url.searchParams.get("project"), url.searchParams.get("path") ?? ""));
    if (url.pathname === "/file") return json(res, 200, await readProjectFile(url.searchParams.get("project"), url.searchParams.get("path") ?? ""));
    if (url.pathname === "/apis") return json(res, 200, { apis: await scanApis() });
    if (url.pathname === "/events") return json(res, 200, { events: await recentChanges() });
    if (url.pathname === "/proxy" && req.method === "POST") return json(res, 200, await proxyRequest(req));
    if (url.pathname === "/") return text(res, 200, "ZHC Companion server is running.");
    return json(res, 404, { error: "Not found" });
  } catch (error) {
    return json(res, error.statusCode ?? 500, { error: error.message });
  }
}

createServer(handle).listen(PORT, "0.0.0.0", () => {
  console.log(`ZHC Companion server listening on http://0.0.0.0:${PORT}`);
  console.log(`Workspace root: ${WORKSPACE_ROOT}`);
});

