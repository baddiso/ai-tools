// ============================================================
//  CONFIGURATION — ضع مفتاح Gemini API هنا
// ============================================================
const API_KEY = ""; // ← ضع مفتاح Gemini API هنا

// ============================================================
//  GEMINI API HELPERS
// ============================================================
async function callGemini(model, contents, config = {}) {
  const body = { model, contents, generationConfig: config };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message || "Gemini API error");
  }
  return res.json();
}

// ============================================================
//  IMAGE API — يتصل بسيرفر Vercel الذي يتصل بـ Gemini
//  هذا يحل مشكلة CORS نهائياً
// ============================================================
async function callImageAPI(parts) {
  const res = await fetch("/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ parts }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "فشل الاتصال بالخادم");
  return `data:${data.mimeType};base64,${data.image}`;
}

function showImageResult(src, resultId, filename) {
  const resultEl = document.getElementById(resultId);
  resultEl.innerHTML = "";
  const img = document.createElement("img");
  img.src = src;
  img.style.cssText = "max-width:100%;max-height:380px;border-radius:8px;";
  resultEl.appendChild(img);
  const a = document.createElement("a");
  a.href = src;
  a.download = filename;
  a.className = "download-btn";
  a.innerHTML = '<i class="fas fa-download"></i> تحميل الصورة';
  resultEl.appendChild(a);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
  });
}

// ============================================================
//  APP STATE
// ============================================================
let currentApp = "tools"; // "tools" | "teacher"
let activeToolTab = "generate";

// Teacher app state
let teacherStep = 1;
let teacherData = { exampleText: "", level: "الصف الأول", subject: "اللغة العربية", topic: "", assessmentType: "امتحان فصلي", notes: "", generatedContent: "" };

// ============================================================
//  NAVIGATION
// ============================================================
function switchApp(app) {
  currentApp = app;
  document.querySelectorAll(".app-nav-btn").forEach(b => b.classList.remove("active"));
  document.querySelector(`[data-app="${app}"]`).classList.add("active");
  document.getElementById("tools-app").style.display = app === "tools" ? "block" : "none";
  document.getElementById("teacher-app").style.display = app === "teacher" ? "block" : "none";
}

function switchToolTab(tab) {
  activeToolTab = tab;
  document.querySelectorAll(".tool-tab-btn").forEach(b => b.classList.remove("active"));
  document.querySelector(`[data-tab="${tab}"]`).classList.add("active");
  document.querySelectorAll(".tool-panel").forEach(p => p.style.display = "none");
  document.getElementById(`panel-${tab}`).style.display = "block";
}

// ============================================================
//  TOOL 1 — IMAGE GENERATOR
// ============================================================
async function generateImage() {
  const prompt = document.getElementById("gen-prompt").value.trim();
  if (!prompt) return showError("gen-error", "الرجاء إدخال وصف لإنشاء الصورة.");
  clearError("gen-error");
  setLoading("gen-btn", "gen-spinner", true);
  document.getElementById("gen-result").innerHTML = `<p style="color:var(--text2)">⏳ جاري توليد الصورة...</p>`;
  try {
    const src = await callImageAPI([{ text: prompt }]);
    showImageResult(src, "gen-result", "generated.png");
  } catch (e) {
    showError("gen-error", "حدث خطأ: " + e.message);
    document.getElementById("gen-result").innerHTML = "";
  } finally {
    setLoading("gen-btn", "gen-spinner", false);
  }
}

// ============================================================
//  TOOL 2 — IMAGE EDITOR
// ============================================================
async function editImage() {
  const prompt = document.getElementById("edit-prompt").value.trim();
  const fileInput = document.getElementById("edit-file");
  if (!prompt || !fileInput.files[0]) return showError("edit-error", "الرجاء تحميل صورة وتقديم وصف للتعديل.");
  clearError("edit-error");
  setLoading("edit-btn", "edit-spinner", true);
  document.getElementById("edit-result").innerHTML = `<p style="color:var(--text2)">⏳ جاري تعديل الصورة...</p>`;
  try {
    const base64 = await fileToBase64(fileInput.files[0]);
    const mimeType = fileInput.files[0].type;
    const src = await callImageAPI([
      { inlineData: { data: base64, mimeType } },
      { text: prompt }
    ]);
    showImageResult(src, "edit-result", "edited.png");
  } catch (e) {
    showError("edit-error", "حدث خطأ: " + e.message);
    document.getElementById("edit-result").innerHTML = "";
  } finally {
    setLoading("edit-btn", "edit-spinner", false);
  }
}

// ============================================================
//  TOOL 3 — IMAGE MERGER
// ============================================================
async function mergeImages() {
  const prompt = document.getElementById("merge-prompt").value.trim();
  const file1 = document.getElementById("merge-file1").files[0];
  const file2 = document.getElementById("merge-file2").files[0];
  if (!prompt || !file1 || !file2) return showError("merge-error", "الرجاء تحميل الصورتين وتقديم وصف للدمج.");
  clearError("merge-error");
  setLoading("merge-btn", "merge-spinner", true);
  document.getElementById("merge-result").innerHTML = `<p style="color:var(--text2)">⏳ جاري دمج الصور...</p>`;
  try {
    const [b1, b2] = await Promise.all([fileToBase64(file1), fileToBase64(file2)]);
    const src = await callImageAPI([
      { text: prompt },
      { inlineData: { data: b1, mimeType: file1.type } },
      { inlineData: { data: b2, mimeType: file2.type } }
    ]);
    showImageResult(src, "merge-result", "merged.png");
  } catch (e) {
    showError("merge-error", "حدث خطأ: " + e.message);
    document.getElementById("merge-result").innerHTML = "";
  } finally {
    setLoading("merge-btn", "merge-spinner", false);
  }
}

// ============================================================
//  TOOL 4 — TEXT EXTRACTOR
// ============================================================
async function extractText() {
  const fileInput = document.getElementById("extract-file");
  if (!fileInput.files[0]) return showError("extract-error", "الرجاء تحميل صورة لاستخراج النص منها.");
  clearError("extract-error");
  setLoading("extract-btn", "extract-spinner", true);
  document.getElementById("extract-result").value = "";
  try {
    const base64 = await fileToBase64(fileInput.files[0]);
    const mimeType = fileInput.files[0].type;
    const data = await callGemini("gemini-2.0-flash", [{
      parts: [
        { text: "استخرج النص المكتوب بخط اليد من هذه الصورة باللغة العربية. إذا لم يكن هناك نص، أجب بـ 'لم يتم العثور على نص'." },
        { inlineData: { data: base64, mimeType } }
      ]
    }]);
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "لم يتم العثور على نص.";
    document.getElementById("extract-result").value = text;
  } catch (e) {
    showError("extract-error", "حدث خطأ أثناء استخراج النص: " + e.message);
  } finally {
    setLoading("extract-btn", "extract-spinner", false);
  }
}

// ============================================================
//  FILE PREVIEW HELPERS
// ============================================================
function previewImage(inputId, previewId) {
  const input = document.getElementById(inputId);
  const preview = document.getElementById(previewId);
  input.addEventListener("change", () => {
    const file = input.files[0];
    if (file) {
      const url = URL.createObjectURL(file);
      preview.innerHTML = `<img src="${url}" alt="preview"><button class="remove-btn" onclick="removeFile('${inputId}','${previewId}')"><i class="fas fa-times"></i></button>`;
      preview.classList.add("has-file");
    }
  });
}

function removeFile(inputId, previewId) {
  document.getElementById(inputId).value = "";
  const preview = document.getElementById(previewId);
  preview.innerHTML = "";
  preview.classList.remove("has-file");
}

// ============================================================
//  TEACHER APP — STEP NAVIGATION
// ============================================================
function teacherGoStep(n) {
  teacherStep = n;
  document.querySelectorAll(".t-step-content").forEach(el => el.style.display = "none");
  document.getElementById(`t-step-${n}`).style.display = "flex";
  document.querySelectorAll(".t-step-indicator").forEach((el, i) => {
    el.classList.toggle("active", i + 1 <= n);
    el.classList.toggle("current", i + 1 === n);
  });
  document.querySelectorAll(".t-step-divider").forEach((el, i) => {
    el.classList.toggle("filled", i + 1 < n);
  });
}

// ============================================================
//  TEACHER APP — FILE UPLOAD (PDF/DOCX/TXT)
// ============================================================
async function teacherUploadFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const overlay = document.getElementById("t-extract-overlay");
  overlay.style.display = "flex";
  try {
    let text = "";
    if (file.name.endsWith(".txt")) {
      text = await file.text();
    } else if (file.name.endsWith(".pdf")) {
      text = await extractPdfText(file);
    } else if (file.name.endsWith(".docx")) {
      text = await extractDocxText(file);
    } else {
      alert("صيغة غير مدعومة. يرجى رفع PDF أو Word أو TXT.");
    }
    if (text) {
      const ta = document.getElementById("t-example-text");
      ta.value = ta.value ? ta.value + "\n\n" + text : text;
    }
  } catch (err) {
    alert("حدث خطأ أثناء استخراج النص: " + err.message);
  } finally {
    overlay.style.display = "none";
    e.target.value = "";
  }
}

async function extractPdfText(file) {
  // Load PDF.js dynamically
  if (!window.pdfjsLib) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  const ab = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: ab }).promise;
  let full = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    full += content.items.map(it => it.str).join(" ") + "\n\n";
  }
  return full;
}

async function extractDocxText(file) {
  if (!window.mammoth) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js");
  }
  const ab = await file.arrayBuffer();
  const result = await window.mammoth.extractRawText({ arrayBuffer: ab });
  return result.value;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

// ============================================================
//  TEACHER APP — GENERATE
// ============================================================
async function teacherGenerate() {
  const exampleText = document.getElementById("t-example-text").value.trim();
  const level = document.getElementById("t-level").value;
  const subject = document.getElementById("t-subject").value;
  const topic = document.getElementById("t-topic").value.trim();
  const assessmentType = document.getElementById("t-type").value;
  const notes = document.getElementById("t-notes").value.trim();

  if (!exampleText || !topic) return alert("يرجى إدخال المثال وموضوع الدرس للمتابعة.");

  teacherGoStep(3);
  const overlay = document.getElementById("t-gen-overlay");
  overlay.style.display = "flex";
  document.getElementById("t-generated").value = "";

  const prompt = `أنت خبير تربوي في المرحلة الابتدائية.
قم بتحليل هيكل ونمط الامتحان/التقييم التالي بدقة:
"""
${exampleText}
"""

الآن، قم بإنشاء تقييم جديد تماماً لطلاب ${level} في مادة ${subject} حول موضوع "${topic}".
نوع التقييم المطلوب: ${assessmentType}.

التعليمات الصارمة:
1. يجب أن يكون التقييم الجديد مطابقاً تماماً لهيكل ونمط المثال المدخل (نفس عدد الأسئلة، نفس طريقة الصياغة، نفس مستوى الصعوبة).
2. راعِ الملاحظات الإضافية التالية من المعلم: ${notes || "لا توجد ملاحظات إضافية."}
3. استخدم لغة ومفردات تناسب تلاميذ ${level}.
4. أعطني الناتج مباشرة كنص منسق وواضح ليكون جاهزاً للطباعة أو التعديل. لا تضف أي مقدمات أو خاتمات أو شروحات جانبية.`;

  try {
    const data = await callGemini("gemini-2.0-flash", [{ parts: [{ text: prompt }] }]);
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    document.getElementById("t-generated").value = text;
  } catch (e) {
    alert("حدث خطأ أثناء توليد التقييم: " + e.message);
    teacherGoStep(2);
  } finally {
    overlay.style.display = "none";
  }
}

function teacherCopy() {
  const text = document.getElementById("t-generated").value;
  if (!text) return;
  navigator.clipboard.writeText(text);
  const btn = document.getElementById("t-copy-btn");
  btn.innerHTML = '<i class="fas fa-check"></i> تم النسخ!';
  setTimeout(() => { btn.innerHTML = '<i class="fas fa-copy"></i> نسخ النص'; }, 2000);
}

// ============================================================
//  UI UTILITIES
// ============================================================
function showError(id, msg) { const el = document.getElementById(id); if (el) { el.textContent = msg; el.style.display = "block"; } }
function clearError(id) { const el = document.getElementById(id); if (el) { el.textContent = ""; el.style.display = "none"; } }
function setLoading(btnId, spinnerId, state) {
  const btn = document.getElementById(btnId);
  const sp = document.getElementById(spinnerId);
  if (btn) btn.disabled = state;
  if (sp) sp.style.display = state ? "inline-block" : "none";
}

// ============================================================
//  INIT
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  // Tool file previews
  previewImage("edit-file", "edit-preview");
  previewImage("merge-file1", "merge-preview1");
  previewImage("merge-file2", "merge-preview2");
  previewImage("extract-file", "extract-preview");

  // Default states
  switchApp("tools");
  switchToolTab("generate");
  teacherGoStep(1);
});
