const fileInput = document.getElementById("file");
const sampleBtn = document.getElementById("sample");
const runBtn = document.getElementById("run");
const kInput = document.getElementById("k");
const itersInput = document.getElementById("iters");
const statusEl = document.getElementById("status");
const paletteEl = document.getElementById("palette");

const originalCanvas = document.getElementById("original");
const segmentedCanvas = document.getElementById("segmented");
const octx = originalCanvas.getContext("2d");
const sctx = segmentedCanvas.getContext("2d");

function drawGeneratedSample() {
  const w = originalCanvas.width;
  const h = originalCanvas.height;

  const grad = octx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#1f6fe5");
  grad.addColorStop(0.35, "#9e54f2");
  grad.addColorStop(0.7, "#ff6fa2");
  grad.addColorStop(1, "#ffd96a");
  octx.fillStyle = grad;
  octx.fillRect(0, 0, w, h);

  for (let i = 0; i < 34; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 10 + Math.random() * 50;
    const g = octx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `hsla(${Math.random() * 360}, 90%, 70%, 0.8)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(x, y, r, 0, Math.PI * 2);
    octx.fill();
  }

  sctx.drawImage(originalCanvas, 0, 0);
  statusEl.textContent = "Generated sample loaded";
}

function loadImageFile(file) {
  const img = new Image();
  img.onload = () => {
    const w = originalCanvas.width;
    const h = originalCanvas.height;

    octx.fillStyle = "#000";
    octx.fillRect(0, 0, w, h);

    const scale = Math.min(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    octx.drawImage(img, dx, dy, dw, dh);
    sctx.drawImage(originalCanvas, 0, 0);
    statusEl.textContent = `Loaded ${file.name}`;
  };

  img.src = URL.createObjectURL(file);
}

function sqDist(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function runKMeans() {
  const k = Number(kInput.value);
  const iterations = Number(itersInput.value);

  const image = octx.getImageData(0, 0, originalCanvas.width, originalCanvas.height);
  const data = image.data;

  const pixels = [];
  const sampleStep = 2;
  for (let y = 0; y < originalCanvas.height; y += sampleStep) {
    for (let x = 0; x < originalCanvas.width; x += sampleStep) {
      const i = (y * originalCanvas.width + x) * 4;
      pixels.push([data[i], data[i + 1], data[i + 2]]);
    }
  }

  if (pixels.length < k) return;

  const centroids = [];
  for (let i = 0; i < k; i += 1) {
    const p = pixels[Math.floor(Math.random() * pixels.length)];
    centroids.push([...p]);
  }

  const assignments = new Array(pixels.length).fill(0);

  statusEl.textContent = "Running clustering...";

  for (let iter = 0; iter < iterations; iter += 1) {
    for (let i = 0; i < pixels.length; i += 1) {
      let best = 0;
      let bestDist = Infinity;

      for (let c = 0; c < k; c += 1) {
        const d = sqDist(pixels[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      assignments[i] = best;
    }

    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);

    for (let i = 0; i < pixels.length; i += 1) {
      const c = assignments[i];
      sums[c][0] += pixels[i][0];
      sums[c][1] += pixels[i][1];
      sums[c][2] += pixels[i][2];
      sums[c][3] += 1;
    }

    for (let c = 0; c < k; c += 1) {
      if (sums[c][3] === 0) continue;
      centroids[c][0] = Math.round(sums[c][0] / sums[c][3]);
      centroids[c][1] = Math.round(sums[c][1] / sums[c][3]);
      centroids[c][2] = Math.round(sums[c][2] / sums[c][3]);
    }
  }

  const out = sctx.createImageData(originalCanvas.width, originalCanvas.height);

  for (let y = 0; y < originalCanvas.height; y += 1) {
    for (let x = 0; x < originalCanvas.width; x += 1) {
      const idx = (y * originalCanvas.width + x) * 4;
      const p = [data[idx], data[idx + 1], data[idx + 2]];

      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c += 1) {
        const d = sqDist(p, centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }

      out.data[idx] = centroids[best][0];
      out.data[idx + 1] = centroids[best][1];
      out.data[idx + 2] = centroids[best][2];
      out.data[idx + 3] = 255;
    }
  }

  sctx.putImageData(out, 0, 0);

  const sorted = centroids
    .map((c) => ({ rgb: c, pop: assignments.filter((a) => centroids[a] === c).length }))
    .sort((a, b) => b.pop - a.pop);

  paletteEl.innerHTML = sorted
    .map((c) => {
      const hex = `#${c.rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
      return `
        <div class="swatch">
          <div class="swatch-color" style="background:${hex}"></div>
          <div class="swatch-meta">${hex.toUpperCase()}</div>
        </div>
      `;
    })
    .join("");

  statusEl.textContent = `Done: ${k} clusters, ${iterations} iterations`;
}

fileInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) loadImageFile(file);
});

sampleBtn.addEventListener("click", drawGeneratedSample);
runBtn.addEventListener("click", runKMeans);

drawGeneratedSample();
