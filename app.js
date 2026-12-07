pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const fileInfo = document.getElementById("fileInfo");
const targetSize = document.getElementById("targetSize");
const compressBtn = document.getElementById("compressBtn");
const progressBox = document.getElementById("progressBox");
const progressText = document.getElementById("progressText");
const progressFill = document.getElementById("progressFill");
const resultBox = document.getElementById("resultBox");
const origSizeEl = document.getElementById("origSize");
const newSizeEl = document.getElementById("newSize");
const savedPctEl = document.getElementById("savedPct");
const downloadBtn = document.getElementById("downloadBtn");

let selectedFile = null;
let compressedBlob = null;

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function handleFile(file) {
  if (!file || (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf")) {
    alert("Please select a valid PDF file.");
    return;
  }
  selectedFile = file;
  compressedBlob = null;
  resultBox.classList.add("hidden");
  fileInfo.textContent = `${file.name} (${formatMB(file.size)})`;
  compressBtn.disabled = false;
}

browseBtn.addEventListener("click", () => fileInput.click());
dropZone.addEventListener("click", (e) => {
  if (e.target !== browseBtn) fileInput.click();
});
fileInput.addEventListener("change", (e) => handleFile(e.target.files[0]));
dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("dragover"); });
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  handleFile(e.dataTransfer.files[0]);
});

async function buildCompressedPdf(pdfDoc, scale, quality) {
  const { jsPDF } = window.jspdf;
  let outPdf = null;

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    progressText.textContent = `Rendering page ${i} of ${pdfDoc.numPages} (quality ${Math.round(quality * 100)}%)...`;
    progressFill.style.width = `${Math.round((i / pdfDoc.numPages) * 100)}%`;

    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext("2d");

    await page.render({ canvasContext: ctx, viewport }).promise;
    const imgData = canvas.toDataURL("image/jpeg", quality);

    const orientation = viewport.width > viewport.height ? "landscape" : "portrait";
    if (!outPdf) {
      outPdf = new jsPDF({ orientation, unit: "px", format: [viewport.width, viewport.height] });
    } else {
      outPdf.addPage([viewport.width, viewport.height], orientation);
    }
    outPdf.addImage(imgData, "JPEG", 0, 0, viewport.width, viewport.height);
  }

  return outPdf.output("blob");
}

compressBtn.addEventListener("click", async () => {
  if (!selectedFile) return;
  compressBtn.disabled = true;
  progressBox.classList.remove("hidden");
  resultBox.classList.add("hidden");

  try {
    const maxBytes = Number(targetSize.value) * 1024 * 1024;
    const arrayBuffer = await selectedFile.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const presets = [
      { scale: 1.5, quality: 0.8 },
      { scale: 1.25, quality: 0.65 },
      { scale: 1.0, quality: 0.55 },
      { scale: 0.85, quality: 0.45 },
      { scale: 0.7, quality: 0.35 }
    ];

    let blob = null;
    for (const preset of presets) {
      blob = await buildCompressedPdf(pdfDoc, preset.scale, preset.quality);
      if (blob.size <= maxBytes) break;
    }

    compressedBlob = blob;
    origSizeEl.textContent = formatMB(selectedFile.size);
    newSizeEl.textContent = formatMB(blob.size);
    const saved = Math.max(0, Math.round((1 - blob.size / selectedFile.size) * 100));
    savedPctEl.textContent = `${saved}%`;

    progressText.textContent = "Compression complete!";
    resultBox.classList.remove("hidden");
  } catch (err) {
    alert("Could not compress this PDF. It may be password-protected.");
    console.error(err);
  } finally {
    compressBtn.disabled = false;
  }
});

downloadBtn.addEventListener("click", () => {
  if (!compressedBlob || !selectedFile) return;
  const url = URL.createObjectURL(compressedBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = selectedFile.name.replace(/\.pdf$/i, "") + "-compressed.pdf";
  a.click();
  URL.revokeObjectURL(url);
});
