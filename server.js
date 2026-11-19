"use strict";

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const ROOT = __dirname;
const DEFAULT_DATA_FILE = path.join(ROOT, "data", "portfolios.json");
const STATIC_FILES = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/css/styles.css", ["css/styles.css", "text/css; charset=utf-8"]]
]);
const ITEM_FIELDS = ["id", "title", "type", "date", "role", "description", "skills", "reflection", "evidence"];
const REFLECTION_FIELDS = ["whatIDid", "whatILearned", "challenge", "nextStep"];
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_ITEMS_PER_PORTFOLIO = 500;
const MAX_PORTFOLIOS = 200;

function isNonEmptyString(value, maxLength = 2000) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isValidUrl(value) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function validateItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return "Portfolio Item ต้องเป็น JSON object";
  if (!ITEM_FIELDS.every((field) => Object.prototype.hasOwnProperty.call(item, field))) {
    return "Portfolio Item ต้องมี Field เดิมครบทุก Field";
  }
  if (!isNonEmptyString(item.id, 120)
    || !isNonEmptyString(item.title, 120)
    || !isNonEmptyString(item.type, 80)
    || !isValidDate(item.date)
    || !isNonEmptyString(item.role, 100)
    || !isNonEmptyString(item.description, 1200)) {
    return "ข้อมูล Portfolio Item ไม่ครบหรือมีชนิดข้อมูล/ความยาวไม่ถูกต้อง";
  }
  if (!Array.isArray(item.skills) || item.skills.length === 0
    || item.skills.length > 50 || !item.skills.every((skill) => isNonEmptyString(skill, 100))) {
    return "skills ต้องเป็น string[] ที่มีทักษะอย่างน้อย 1 รายการ";
  }
  if (!item.reflection || typeof item.reflection !== "object" || Array.isArray(item.reflection)
    || !REFLECTION_FIELDS.every((field) => isNonEmptyString(item.reflection[field], 800))) {
    return "reflection ต้องเป็น object ที่มีข้อความครบทั้ง 4 Field";
  }
  if (!Array.isArray(item.evidence) || item.evidence.length === 0
    || item.evidence.length > 20 || !item.evidence.every(isValidUrl)) {
    return "evidence ต้องเป็น array ของ URL http(s) อย่างน้อย 1 รายการ";
  }
  if (item.challengeId !== undefined && !isNonEmptyString(item.challengeId, 120)) return "challengeId ต้องเป็น string";
  if (item.hostGroup !== undefined && !isNonEmptyString(item.hostGroup, 120)) return "hostGroup ต้องเป็น string";
  if (item.category !== undefined && !["discover", "mix", "levelup"].includes(item.category)) {
    return "category ต้องเป็น discover, mix หรือ levelup";
  }
  if (item.schemaVersion !== undefined && item.schemaVersion !== "1.0") return "schemaVersion ต้องเป็น 1.0";
  return null;
}

function validatePortfolio(portfolio) {
  return portfolio && typeof portfolio === "object" && !Array.isArray(portfolio)
    && isNonEmptyString(portfolio.id, 120)
    && isNonEmptyString(portfolio.name, 80)
    && isNonEmptyString(portfolio.whatIEnjoy, 500)
    && isNonEmptyString(portfolio.whatIveTried, 500)
    && isNonEmptyString(portfolio.whatImCuriousAbout, 500)
    && Array.isArray(portfolio.items)
    && portfolio.items.length <= MAX_ITEMS_PER_PORTFOLIO
    && portfolio.items.every((item) => validateItem(item) === null);
}

function validateStoredPortfolios(portfolios) {
  if (!Array.isArray(portfolios) || portfolios.length > MAX_PORTFOLIOS
    || !portfolios.every(validatePortfolio)) {
    throw new Error("ไฟล์ข้อมูล Portfolio มีรูปแบบไม่ถูกต้อง");
  }
  const portfolioIds = new Set();
  const itemIds = new Set();
  for (const portfolio of portfolios) {
    if (portfolioIds.has(portfolio.id)) throw new Error("พบ Portfolio ID ซ้ำในไฟล์ข้อมูล");
    portfolioIds.add(portfolio.id);
    for (const item of portfolio.items) {
      if (itemIds.has(item.id)) throw new Error("พบ Item ID ซ้ำในไฟล์ข้อมูล");
      itemIds.add(item.id);
    }
  }
  return portfolios;
}

function createServer(options = {}) {
  const dataFile = options.dataFile || DEFAULT_DATA_FILE;
  let writeQueue = Promise.resolve();

  async function readPortfolios() {
    try {
      return validateStoredPortfolios(JSON.parse(await fs.readFile(dataFile, "utf8")));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await fs.mkdir(path.dirname(dataFile), { recursive: true });
      await fs.writeFile(dataFile, "[]\n", { flag: "wx" }).catch((writeError) => {
        if (writeError.code !== "EEXIST") throw writeError;
      });
      return validateStoredPortfolios(JSON.parse(await fs.readFile(dataFile, "utf8")));
    }
  }

  async function writePortfolios(portfolios) {
    await fs.mkdir(path.dirname(dataFile), { recursive: true });
    const temporaryFile = `${dataFile}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryFile, `${JSON.stringify(portfolios, null, 2)}\n`, { flag: "wx" });
      await fs.rename(temporaryFile, dataFile);
    } catch (error) {
      await fs.rm(temporaryFile, { force: true });
      throw error;
    }
  }

  function mutatePortfolios(update) {
    const operation = writeQueue.catch(() => {}).then(async () => {
      const portfolios = await readPortfolios();
      const result = await update(portfolios);
      if (result.changed) await writePortfolios(portfolios);
      return result;
    });
    writeQueue = operation.then(() => undefined, () => undefined);
    return operation;
  }

  async function readBody(request) {
    let size = 0;
    const chunks = [];
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const error = new Error("ข้อมูลที่ส่งมามีขนาดเกิน 1 MB");
        error.statusCode = 413;
        throw error;
      }
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      const error = new Error("Request body ต้องเป็น JSON ที่ถูกต้อง");
      error.statusCode = 400;
      throw error;
    }
  }

  function send(response, statusCode, payload, headers = {}) {
    response.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...headers
    });
    response.end(JSON.stringify(payload));
  }

  async function serveStatic(pathname, response) {
    const file = STATIC_FILES.get(pathname);
    if (!file) return false;
    const contents = await fs.readFile(path.join(ROOT, file[0]));
    response.writeHead(200, {
      "Content-Type": file[1],
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' https://cdn.jsdelivr.net; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    });
    response.end(contents);
    return true;
  }

  const server = http.createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, "http://localhost").pathname;
      if (request.method === "GET" && pathname === "/api/portfolios") {
        return send(response, 200, { portfolios: await readPortfolios() });
      }
      if (request.method === "POST" && pathname === "/api/portfolios") {
        const input = await readBody(request);
        if (!input || typeof input !== "object" || Array.isArray(input)) {
          return send(response, 400, { error: "ข้อมูล Portfolio ต้องเป็น JSON object" });
        }
        const portfolio = {
          id: `portfolio-${randomUUID()}`,
          name: input.name,
          whatIEnjoy: input.whatIEnjoy,
          whatIveTried: input.whatIveTried,
          whatImCuriousAbout: input.whatImCuriousAbout,
          items: []
        };
        if (!validatePortfolio(portfolio)) {
          return send(response, 400, { error: "กรุณากรอกข้อมูล Portfolio ให้ครบและถูกต้อง" });
        }
        const result = await mutatePortfolios((portfolios) => {
          if (portfolios.length >= MAX_PORTFOLIOS) {
            return { status: 400, body: { error: "มี Portfolio ถึงจำนวนสูงสุดแล้ว" } };
          }
          portfolios.push(portfolio);
          return { status: 201, body: { portfolio }, changed: true };
        });
        return send(response, result.status, result.body);
      }

      const itemMatch = pathname.match(/^\/api\/portfolios\/([^/]+)\/items(?:\/([^/]+))?$/);
      if (request.method === "POST" && itemMatch && !itemMatch[2]) {
        const portfolioId = decodeURIComponent(itemMatch[1]);
        const item = await readBody(request);
        const validationError = validateItem(item);
        if (validationError) return send(response, 400, { error: validationError });
        const result = await mutatePortfolios((portfolios) => {
          const portfolio = portfolios.find((entry) => entry.id === portfolioId);
          if (!portfolio) return { status: 404, body: { error: "ไม่พบ Portfolio ปลายทาง" } };
          if (portfolios.some((entry) => entry.items.some((existing) => existing.id === item.id))) {
            return { status: 409, body: { error: "Item ID นี้มีอยู่แล้ว กรุณาตรวจสอบข้อมูลก่อนบันทึก" } };
          }
          if (portfolio.items.length >= MAX_ITEMS_PER_PORTFOLIO) {
            return { status: 400, body: { error: "Portfolio นี้มี Item ถึงจำนวนสูงสุดแล้ว" } };
          }
          portfolio.items.push(item);
          return { status: 201, body: { portfolio }, changed: true };
        });
        return send(response, result.status, result.body);
      }
      if (request.method === "DELETE" && itemMatch && itemMatch[2]) {
        const portfolioId = decodeURIComponent(itemMatch[1]);
        const itemId = decodeURIComponent(itemMatch[2]);
        const result = await mutatePortfolios((portfolios) => {
          const portfolio = portfolios.find((entry) => entry.id === portfolioId);
          if (!portfolio) return { status: 404, body: { error: "ไม่พบ Portfolio" } };
          const itemIndex = portfolio.items.findIndex((item) => item.id === itemId);
          if (itemIndex < 0) return { status: 404, body: { error: "ไม่พบ Portfolio Item" } };
          portfolio.items.splice(itemIndex, 1);
          return { status: 200, body: { portfolio }, changed: true };
        });
        return send(response, result.status, result.body);
      }
      const portfolioMatch = pathname.match(/^\/api\/portfolios\/([^/]+)$/);
      if (request.method === "DELETE" && portfolioMatch) {
        const portfolioId = decodeURIComponent(portfolioMatch[1]);
        const result = await mutatePortfolios((portfolios) => {
          const index = portfolios.findIndex((entry) => entry.id === portfolioId);
          if (index < 0) return { status: 404, body: { error: "ไม่พบ Portfolio" } };
          portfolios.splice(index, 1);
          return { status: 200, body: { portfolios }, changed: true };
        });
        return send(response, result.status, result.body);
      }
      if (request.method === "GET" && await serveStatic(pathname, response)) return;
      if (pathname.startsWith("/api/")) return send(response, 404, { error: "ไม่พบ API endpoint" });
      return send(response, 404, { error: "ไม่พบหน้าเว็บ" }, { "Content-Type": "application/json; charset=utf-8" });
    } catch (error) {
      const status = error.statusCode || 500;
      if (status >= 500) console.error("Request failed:", error);
      return send(response, status, { error: status === 500 ? "Server ไม่สามารถดำเนินการได้ กรุณาลองใหม่ภายหลัง" : error.message });
    }
  });

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "0.0.0.0";
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error("PORT ต้องเป็นตัวเลขระหว่าง 1 ถึง 65535");
    process.exitCode = 1;
  } else {
    createServer().listen(port, host, () => {
      console.log(`Power Up! Portfolio listening on http://${host}:${port}`);
    });
  }
}

module.exports = { createServer, validateItem, validatePortfolio, validateStoredPortfolios };
