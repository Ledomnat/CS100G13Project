"use strict";

const portfolioForm = document.querySelector("#portfolio-form");
const itemForm = document.querySelector("#item-form");
const portfolioList = document.querySelector("#portfolio-list");
const createPanel = document.querySelector("#create-panel");
const portfolioView = document.querySelector("#portfolio-view");
const storageMessage = document.querySelector("#storage-message");
const appMessage = document.querySelector("#app-message");
const portfolioError = document.querySelector("#portfolio-error");
const itemError = document.querySelector("#item-error");
const importError = document.querySelector("#import-error");
const newPortfolioButton = document.querySelector("#new-portfolio-button");
const deletePortfolioButton = document.querySelector("#delete-portfolio-button");
const importPortfolioSelect = document.querySelector("#import-portfolio");

let portfolios = [];
let selectedPortfolioId = null;
let importedItem = null;
let messageTimer;

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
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

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function makeItemId() {
  const suffix = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `item-${suffix}`;
}

function validatePortfolioItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return "ข้อมูลต้องเป็น JSON object";
  const required = ["id", "title", "type", "date", "role", "description", "skills", "reflection", "evidence"];
  if (!required.every((key) => Object.prototype.hasOwnProperty.call(item, key))) {
    return "Portfolio Item ต้องมี Field เดิมครบทุก Field";
  }
  if (![item.id, item.title, item.type, item.role, item.description].every(isNonEmptyString) || !isValidDate(item.date)) {
    return "ตรวจสอบ id, title, type, date, role และ description ให้เป็นข้อความและวันที่ YYYY-MM-DD";
  }
  if (!Array.isArray(item.skills) || item.skills.length === 0 || !item.skills.every(isNonEmptyString)) {
    return "skills ต้องเป็น string[] ที่มีทักษะอย่างน้อย 1 รายการ";
  }
  const reflectionFields = ["whatIDid", "whatILearned", "challenge", "nextStep"];
  if (!item.reflection || typeof item.reflection !== "object" || Array.isArray(item.reflection)
    || !reflectionFields.every((field) => isNonEmptyString(item.reflection[field]))) {
    return "reflection ต้องเป็น object ที่มีข้อความครบทั้ง 4 Field";
  }
  if (!Array.isArray(item.evidence) || item.evidence.length === 0 || !item.evidence.every(isValidUrl)) {
    return "evidence ต้องเป็น array ของ URL http(s) อย่างน้อย 1 รายการ";
  }
  if (item.challengeId !== undefined && !isNonEmptyString(item.challengeId)) return "challengeId ต้องเป็น string";
  if (item.hostGroup !== undefined && !isNonEmptyString(item.hostGroup)) return "hostGroup ต้องเป็น string";
  if (item.category !== undefined && !["discover", "mix", "levelup"].includes(item.category)) {
    return "category ต้องเป็น discover, mix หรือ levelup";
  }
  if (item.schemaVersion !== undefined && item.schemaVersion !== "1.0") return "schemaVersion ต้องเป็น 1.0";
  return null;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Server ส่งข้อมูลกลับมาในรูปแบบที่ไม่ถูกต้อง");
  }
  if (!response.ok) throw new Error(result.error || `Server ตอบกลับด้วยสถานะ ${response.status}`);
  return result;
}

function showNotice(message, isError = false) {
  window.clearTimeout(messageTimer);
  appMessage.textContent = message;
  appMessage.classList.toggle("error-notice", isError);
  appMessage.hidden = false;
  if (!isError) {
    messageTimer = window.setTimeout(() => {
      appMessage.hidden = true;
    }, 3500);
  }
}

function showFormError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function clearFormError(element) {
  element.textContent = "";
  element.hidden = true;
}

function selectedPortfolio() {
  return portfolios.find((portfolio) => portfolio.id === selectedPortfolioId) || null;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderPortfolioList() {
  portfolioList.replaceChildren();
  document.querySelector("#portfolio-count").textContent = String(portfolios.length);
  document.querySelector("#empty-portfolios").hidden = portfolios.length > 0;

  portfolios.forEach((portfolio) => {
    const listItem = document.createElement("li");
    const button = createElement("button", "portfolio-choice");
    button.type = "button";
    button.setAttribute("aria-current", String(portfolio.id === selectedPortfolioId));
    const avatar = createElement("span", "choice-avatar", portfolio.name.trim().charAt(0).toUpperCase());
    avatar.setAttribute("aria-hidden", "true");
    const copy = createElement("span", "choice-copy");
    copy.append(
      createElement("span", "choice-name", portfolio.name),
      createElement("span", "choice-meta", `${portfolio.items.length} ${portfolio.items.length === 1 ? "item" : "items"}`)
    );
    button.append(avatar, copy);
    button.addEventListener("click", () => {
      selectedPortfolioId = portfolio.id;
      render();
    });
    listItem.append(button);
    portfolioList.append(listItem);
  });

  const destination = importPortfolioSelect.value;
  importPortfolioSelect.replaceChildren();
  portfolios.forEach((portfolio) => {
    const option = createElement("option", "", portfolio.name);
    option.value = portfolio.id;
    importPortfolioSelect.append(option);
  });
  if (portfolios.some((portfolio) => portfolio.id === destination)) {
    importPortfolioSelect.value = destination;
  } else if (portfolios.some((portfolio) => portfolio.id === selectedPortfolioId)) {
    importPortfolioSelect.value = selectedPortfolioId;
  }
  importPortfolioSelect.disabled = portfolios.length === 0;
  document.querySelector("#import-item-button").disabled = portfolios.length === 0;
  document.querySelector("#export-portfolio-button").disabled = portfolios.length === 0;
}

function appendReflection(container, label, value) {
  const entry = document.createElement("div");
  entry.append(createElement("dt", "", label), createElement("dd", "", value));
  container.append(entry);
}

function renderItem(item) {
  const card = createElement("article", "item-card");
  const header = createElement("div", "item-card-header");
  const titleGroup = document.createElement("div");
  titleGroup.append(createElement("h3", "item-title", item.title));
  const meta = createElement("div", "item-meta");
  meta.append(
    createElement("span", "type-chip", item.type),
    createElement("span", "", item.date),
    createElement("span", "", `Role: ${item.role}`)
  );
  titleGroup.append(meta);
  const deleteButton = createElement("button", "delete-item", "ลบ Item");
  deleteButton.type = "button";
  deleteButton.setAttribute("aria-label", `ลบ ${item.title}`);
  deleteButton.addEventListener("click", () => removeItem(item.id));
  header.append(titleGroup, deleteButton);
  card.append(header, createElement("p", "item-description", item.description));

  const skills = createElement("ul", "tag-list");
  item.skills.forEach((skill) => skills.append(createElement("li", "", skill)));
  card.append(skills);

  const reflection = createElement("dl", "reflection");
  appendReflection(reflection, "What I did", item.reflection.whatIDid);
  appendReflection(reflection, "What I learned", item.reflection.whatILearned);
  appendReflection(reflection, "Challenge", item.reflection.challenge);
  appendReflection(reflection, "Next step", item.reflection.nextStep);
  card.append(reflection);

  const evidence = createElement("div", "evidence-list");
  item.evidence.forEach((url) => {
    const link = createElement("a", "", url);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", `เปิดหลักฐาน ${url} ในแท็บใหม่`);
    evidence.append(link);
  });
  card.append(evidence);

  const metadata = ["challengeId", "hostGroup", "category", "schemaVersion"]
    .filter((key) => item[key] !== undefined)
    .map((key) => `${key}: ${item[key]}`);
  if (metadata.length > 0) card.append(createElement("p", "item-meta mb-0", metadata.join(" · ")));
  return card;
}

function renderSelectedPortfolio() {
  const portfolio = selectedPortfolio();
  portfolioView.hidden = portfolio === null;
  if (!portfolio) return;

  document.querySelector("#profile-avatar").textContent = portfolio.name.trim().charAt(0).toUpperCase();
  document.querySelector("#profile-name").textContent = portfolio.name;
  document.querySelector("#profile-count").textContent = `${portfolio.items.length} ${portfolio.items.length === 1 ? "Portfolio Item" : "Portfolio Items"}`;
  document.querySelector("#profile-enjoy").textContent = portfolio.whatIEnjoy;
  document.querySelector("#profile-tried").textContent = portfolio.whatIveTried;
  document.querySelector("#profile-curious").textContent = portfolio.whatImCuriousAbout;
  document.querySelector("#item-count").textContent = `${portfolio.items.length} ${portfolio.items.length === 1 ? "item" : "items"}`;
  const itemsList = document.querySelector("#items-list");
  itemsList.replaceChildren(...portfolio.items.map(renderItem));
  document.querySelector("#empty-items").hidden = portfolio.items.length > 0;
}

function render() {
  renderPortfolioList();
  renderSelectedPortfolio();
  createPanel.hidden = portfolios.length > 0;
  if (portfolios.length === 0) {
    portfolioView.hidden = true;
    createPanel.hidden = false;
  }
}

function clearForm(form, errorElement) {
  form.reset();
  clearFormError(errorElement);
}

portfolioForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFormError(portfolioError);
  if (!portfolioForm.reportValidity()) return;

  const formData = new FormData(portfolioForm);
  const portfolio = {
    name: formData.get("name").trim(),
    whatIEnjoy: formData.get("whatIEnjoy").trim(),
    whatIveTried: formData.get("whatIveTried").trim(),
    whatImCuriousAbout: formData.get("whatImCuriousAbout").trim()
  };
  if (!Object.values(portfolio).every(isNonEmptyString)) {
    showFormError(portfolioError, "กรุณากรอกข้อมูลให้ครบทุกช่อง และอย่าเว้นว่างไว้");
    return;
  }
  try {
    const result = await api("/api/portfolios", { method: "POST", body: JSON.stringify(portfolio) });
    portfolios.push(result.portfolio);
    selectedPortfolioId = result.portfolio.id;
    clearForm(portfolioForm, portfolioError);
    render();
    showNotice("สร้าง Portfolio และบันทึกบน Server เรียบร้อยแล้ว");
  } catch (error) {
    showFormError(portfolioError, `บันทึก Portfolio ไม่สำเร็จ: ${error.message}`);
  }
});

itemForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFormError(itemError);
  if (importedItem && !document.querySelector("#import-reflection-reviewed").checked) {
    showFormError(itemError, "กรุณาตรวจและยืนยัน Reflection ก่อนบันทึก Item ที่นำเข้า");
    return;
  }
  if (!itemForm.reportValidity()) return;

  const formData = new FormData(itemForm);
  const skills = formData.get("skills").split(",").map((skill) => skill.trim()).filter(Boolean);
  const evidence = formData.get("evidence").split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  const date = formData.get("date");
  if (!isValidDate(date)) {
    showFormError(itemError, "วันที่ไม่ถูกต้อง กรุณาเลือกวันที่จริงในรูปแบบ YYYY-MM-DD");
    return;
  }
  if (skills.length === 0) {
    showFormError(itemError, "กรุณาระบุทักษะอย่างน้อย 1 รายการ");
    return;
  }
  if (evidence.length === 0 || !evidence.every(isValidUrl)) {
    showFormError(itemError, "กรุณาใส่ URL หลักฐาน http:// หรือ https:// อย่างน้อย 1 รายการ");
    return;
  }

  const item = {
    ...(importedItem || {}),
    id: importedItem ? importedItem.id : makeItemId(),
    title: formData.get("title").trim(),
    type: formData.get("type").trim(),
    date,
    role: formData.get("role").trim(),
    description: formData.get("description").trim(),
    skills,
    reflection: {
      whatIDid: formData.get("whatIDid").trim(),
      whatILearned: formData.get("whatILearned").trim(),
      challenge: formData.get("challenge").trim(),
      nextStep: formData.get("nextStep").trim()
    },
    evidence
  };
  const validationError = validatePortfolioItem(item);
  if (validationError) {
    showFormError(itemError, validationError);
    return;
  }

  const targetPortfolioId = importedItem ? importPortfolioSelect.value : selectedPortfolioId;
  if (!targetPortfolioId || !portfolios.some((portfolio) => portfolio.id === targetPortfolioId)) {
    showFormError(itemError, "กรุณาเลือก Portfolio ปลายทางก่อนบันทึก");
    return;
  }
  if (portfolios.some((portfolio) => portfolio.items.some((existing) => existing.id === item.id))) {
    showFormError(itemError, "Item ID นี้มีอยู่แล้ว กรุณาตรวจสอบข้อมูล JSON");
    return;
  }

  try {
    const result = await api(`/api/portfolios/${encodeURIComponent(targetPortfolioId)}/items`, {
      method: "POST",
      body: JSON.stringify(item)
    });
    portfolios = portfolios.map((portfolio) => portfolio.id === result.portfolio.id ? result.portfolio : portfolio);
    selectedPortfolioId = result.portfolio.id;
    importedItem = null;
    document.querySelector("#import-item-json").value = "";
    document.querySelector("#import-success").hidden = true;
    document.querySelector("#import-reflection-confirmation").hidden = true;
    document.querySelector("#import-reflection-reviewed").checked = false;
    document.querySelector("#cancel-import-button").hidden = true;
    clearForm(itemForm, itemError);
    render();
    showNotice("เพิ่ม Portfolio Item และบันทึกบน Server เรียบร้อยแล้ว");
  } catch (error) {
    showFormError(itemError, `บันทึก Item ไม่สำเร็จ: ${error.message}`);
  }
});

document.querySelector("#import-item-button").addEventListener("click", () => {
  clearFormError(importError);
  document.querySelector("#import-success").hidden = true;
  let item;
  try {
    item = JSON.parse(document.querySelector("#import-item-json").value);
  } catch {
    showFormError(importError, "JSON ไม่ถูกต้อง กรุณาตรวจสอบวงเล็บ เครื่องหมายคำพูด และ comma");
    return;
  }
  const validationError = validatePortfolioItem(item);
  if (validationError) {
    showFormError(importError, validationError);
    return;
  }
  if (portfolios.some((portfolio) => portfolio.items.some((existing) => existing.id === item.id))) {
    showFormError(importError, "Item ID นี้ถูกใช้ใน Portfolio แล้ว กรุณาตรวจสอบ JSON");
    return;
  }
  if (portfolios.length === 0 || !importPortfolioSelect.value) {
    showFormError(importError, "กรุณาสร้าง Portfolio ก่อนนำเข้า Item");
    return;
  }

  importedItem = item;
  if (portfolios.some((portfolio) => portfolio.id === selectedPortfolioId)) {
    importPortfolioSelect.value = selectedPortfolioId;
  }
  const fields = {
    title: item.title,
    type: item.type,
    date: item.date,
    role: item.role,
    description: item.description,
    skills: item.skills.join(", "),
    whatIDid: item.reflection.whatIDid,
    whatILearned: item.reflection.whatILearned,
    challenge: item.reflection.challenge,
    nextStep: item.reflection.nextStep,
    evidence: item.evidence.join("\n")
  };
  Object.entries(fields).forEach(([name, value]) => { itemForm.elements.namedItem(name).value = value; });
  clearFormError(itemError);
  document.querySelector("#import-success").textContent = "นำเข้าแล้ว กรุณาตรวจและปรับ Reflection ให้ตรงกับสิ่งที่คุณทำจริง แล้วกดบันทึก Item";
  document.querySelector("#import-success").hidden = false;
  document.querySelector("#import-reflection-confirmation").hidden = false;
  document.querySelector("#import-reflection-reviewed").checked = false;
  document.querySelector("#cancel-import-button").hidden = false;
  itemForm.scrollIntoView({ behavior: "smooth", block: "start" });
  itemForm.elements.namedItem("whatIDid").focus();
});

document.querySelector("#cancel-import-button").addEventListener("click", () => {
  importedItem = null;
  document.querySelector("#import-item-json").value = "";
  document.querySelector("#import-success").hidden = true;
  document.querySelector("#import-reflection-confirmation").hidden = true;
  document.querySelector("#import-reflection-reviewed").checked = false;
  document.querySelector("#cancel-import-button").hidden = true;
  clearForm(itemForm, itemError);
});

["whatIDid", "whatILearned", "challenge", "nextStep"].forEach((field) => {
  itemForm.elements.namedItem(field).addEventListener("input", () => {
    if (importedItem) document.querySelector("#import-reflection-reviewed").checked = false;
  });
});

newPortfolioButton.addEventListener("click", () => {
  createPanel.hidden = false;
  portfolioForm.querySelector('[name="name"]').focus();
  createPanel.scrollIntoView({ behavior: "smooth", block: "start" });
});

deletePortfolioButton.addEventListener("click", async () => {
  const portfolio = selectedPortfolio();
  if (!portfolio || !window.confirm(`ต้องการลบ Portfolio "${portfolio.name}" และ Items ทั้งหมดใช่หรือไม่?`)) return;
  try {
    const result = await api(`/api/portfolios/${encodeURIComponent(portfolio.id)}`, { method: "DELETE" });
    portfolios = result.portfolios;
    selectedPortfolioId = portfolios.length > 0 ? portfolios[0].id : null;
    render();
    showNotice("ลบ Portfolio เรียบร้อยแล้ว");
  } catch (error) {
    showNotice(`ลบ Portfolio ไม่สำเร็จ: ${error.message}`, true);
  }
});

async function removeItem(itemId) {
  const portfolio = selectedPortfolio();
  if (!portfolio) return;
  const item = portfolio.items.find((entry) => entry.id === itemId);
  if (!item || !window.confirm(`ต้องการลบ Item "${item.title}" ใช่หรือไม่?`)) return;
  try {
    const result = await api(`/api/portfolios/${encodeURIComponent(portfolio.id)}/items/${encodeURIComponent(itemId)}`, {
      method: "DELETE"
    });
    portfolios = portfolios.map((entry) => entry.id === result.portfolio.id ? result.portfolio : entry);
    render();
    showNotice("ลบ Portfolio Item เรียบร้อยแล้ว");
  } catch (error) {
    showNotice(`ลบ Portfolio Item ไม่สำเร็จ: ${error.message}`, true);
  }
}

document.querySelector("#export-portfolio-button").addEventListener("click", () => {
  const portfolio = selectedPortfolio();
  if (!portfolio) {
    showNotice("กรุณาเลือก Portfolio ที่ต้องการ Export", true);
    return;
  }
  const blob = new Blob([`${JSON.stringify(portfolio, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-portfolio.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
});

async function initialize() {
  try {
    const result = await api("/api/portfolios");
    portfolios = result.portfolios;
    selectedPortfolioId = portfolios.length > 0 ? portfolios[0].id : null;
    render();
  } catch (error) {
    storageMessage.textContent = `เชื่อมต่อ Server ไม่สำเร็จ: ${error.message} กรุณาเปิด Web App ผ่าน Server`;
    storageMessage.hidden = false;
    portfolioForm.querySelector('button[type="submit"]').disabled = true;
    itemForm.querySelector('button[type="submit"]').disabled = true;
    newPortfolioButton.disabled = true;
    document.querySelector("#import-item-button").disabled = true;
    document.querySelector("#export-portfolio-button").disabled = true;
  }
}

initialize();
