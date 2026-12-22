const compact = new Intl.NumberFormat("en-AU", { notation: "compact", maximumFractionDigits: 1 });
const wholeNumber = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const chartState = new WeakMap();

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function sizeCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width: rect.width, height: rect.height };
}

export function niceAxisBounds(values, startAtZero = true) {
  const finite = values.filter((value) => Number.isFinite(value));
  if (!finite.length) return { min: 0, max: 4, step: 1 };
  const rawMin = startAtZero ? 0 : Math.min(...finite);
  const rawMax = Math.max(...finite);
  const rawSpan = Math.max(1, rawMax - rawMin);
  const roughStep = rawSpan / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const residual = roughStep / magnitude;
  const niceFactor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10;
  const step = Math.max(1, Math.ceil(niceFactor * magnitude));
  const min = startAtZero ? 0 : Math.max(0, Math.floor(rawMin / step) * step);
  const max = Math.max(min + step * 4, Math.ceil(rawMax / step) * step);
  const adjustedStep = Math.ceil((max - min) / 4);
  return { min, max: min + adjustedStep * 4, step: adjustedStep };
}

function formatTick(value) {
  if (Math.abs(value) >= 10000) return compact.format(value);
  return wholeNumber.format(Math.round(value));
}

function ensureTooltip(canvas) {
  const frame = canvas.parentElement;
  if (!frame) return null;
  let tooltip = frame.querySelector(".chart-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.className = "chart-tooltip";
    tooltip.hidden = true;
    frame.appendChild(tooltip);
  }
  return tooltip;
}

function drawChart(canvas, series, options = {}, hoverDate = null) {
  const { context, width, height } = sizeCanvas(canvas);
  context.clearRect(0, 0, width, height);
  const all = series.flatMap((item) => item.points).filter((point) => Number.isFinite(point.value));
  if (!all.length) {
    context.fillStyle = "#6d6367";
    context.font = "14px Bai Jamjuree, Arial";
    context.fillText("No chart data available for this period.", 18, 32);
    return null;
  }

  const dualAxis = series.some((item) => item.axis === "right");
  const padding = {
    top: 28,
    right: dualAxis ? (width < 520 ? 44 : 56) : 20,
    bottom: 38,
    left: width < 520 ? 46 : 60,
  };
  const plotWidth = Math.max(10, width - padding.left - padding.right);
  const plotHeight = Math.max(10, height - padding.top - padding.bottom);

  const times = all.map((point) => new Date(`${point.date}T00:00:00Z`).getTime());
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);

  const leftPoints = series.filter((item) => item.axis !== "right").flatMap((item) => item.points).map((point) => point.value);
  const rightPoints = series.filter((item) => item.axis === "right").flatMap((item) => item.points).map((point) => point.value);
  const leftBounds = niceAxisBounds(leftPoints, options.startAtZero !== false);
  const rightBounds = dualAxis ? niceAxisBounds(rightPoints, true) : leftBounds;

  const x = (date) => {
    const time = new Date(`${date}T00:00:00Z`).getTime();
    return minTime === maxTime
      ? padding.left + plotWidth / 2
      : padding.left + ((time - minTime) / (maxTime - minTime)) * plotWidth;
  };
  const yFor = (value, axis = "left") => {
    const bounds = axis === "right" ? rightBounds : leftBounds;
    return padding.top + (1 - ((value - bounds.min) / Math.max(1, bounds.max - bounds.min))) * plotHeight;
  };

  context.font = "11px Bai Jamjuree, Arial";
  context.strokeStyle = "#eadfe2";
  context.lineWidth = 1;
  for (let tick = 0; tick <= 4; tick += 1) {
    const tickY = padding.top + (plotHeight / 4) * tick;
    const leftValue = leftBounds.max - leftBounds.step * tick;
    context.beginPath();
    context.moveTo(padding.left, tickY);
    context.lineTo(width - padding.right, tickY);
    context.stroke();

    context.fillStyle = "#746a6e";
    context.textAlign = "right";
    context.textBaseline = "middle";
    context.fillText(formatTick(leftValue), padding.left - 8, tickY);

    if (dualAxis) {
      const rightValue = rightBounds.max - rightBounds.step * tick;
      context.fillStyle = "#4a4245";
      context.textAlign = "left";
      context.fillText(formatTick(rightValue), width - padding.right + 8, tickY);
    }
  }

  const fractions = minTime === maxTime ? [0.5] : [0, 0.5, 1];
  fractions.forEach((fraction) => {
    const time = minTime + (maxTime - minTime) * fraction;
    const tickX = padding.left + plotWidth * fraction;
    context.fillStyle = "#746a6e";
    context.textAlign = fraction === 0 ? "left" : fraction === 1 ? "right" : "center";
    context.textBaseline = "top";
    context.fillText(shortDate.format(new Date(time)), tickX, height - padding.bottom + 12);
  });

  if (hoverDate) {
    const hoverX = x(hoverDate);
    context.save();
    context.strokeStyle = "rgba(214, 29, 36, 0.35)";
    context.lineWidth = 1;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(hoverX, padding.top);
    context.lineTo(hoverX, height - padding.bottom);
    context.stroke();
    context.restore();
  }

  series.forEach((item) => {
    const valid = item.points.filter((point) => Number.isFinite(point.value));
    if (!valid.length) return;
    context.beginPath();
    valid.forEach((point, index) => {
      const px = x(point.date);
      const py = yFor(point.value, item.axis);
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.strokeStyle = item.colour;
    context.lineWidth = 2.5;
    context.stroke();

    valid.forEach((point, index) => {
      const isHovered = hoverDate && point.date === hoverDate;
      const isLast = index === valid.length - 1;
      if (!isHovered && !isLast && valid.length > 24) return;
      context.beginPath();
      context.arc(x(point.date), yFor(point.value, item.axis), isHovered ? 5.5 : isLast ? 4 : 2.5, 0, Math.PI * 2);
      context.fillStyle = item.colour;
      context.fill();
      if (isHovered) {
        context.strokeStyle = "#ffffff";
        context.lineWidth = 2;
        context.stroke();
      }
    });
  });

  let legendX = padding.left;
  series.forEach((item) => {
    context.fillStyle = item.colour;
    context.fillRect(legendX, 7, 12, 3);
    context.fillStyle = "#4e4649";
    context.textAlign = "left";
    context.textBaseline = "top";
    const label = dualAxis ? `${item.name} (${item.axis === "right" ? "right" : "left"})` : item.name;
    context.fillText(label, legendX + 17, 2);
    legendX += context.measureText(label).width + 38;
  });

  const dateMap = new Map();
  series.forEach((item) => {
    item.points.forEach((point) => {
      if (!Number.isFinite(point.value)) return;
      if (!dateMap.has(point.date)) {
        dateMap.set(point.date, {
          date: point.date,
          x: x(point.date),
          note: point.note ?? "",
          values: [],
        });
      }
      const entry = dateMap.get(point.date);
      if (!entry.note && point.note) entry.note = point.note;
      entry.values.push({ name: item.name, colour: item.colour, value: point.value });
    });
  });

  return {
    points: [...dateMap.values()].sort((a, b) => a.x - b.x),
    width,
    height,
    padding,
  };
}

function bindTooltipHandlers(canvas) {
  if (canvas.dataset.tooltipBound === "true") return;
  canvas.dataset.tooltipBound = "true";

  const hide = () => {
    const state = chartState.get(canvas);
    if (!state) return;
    const tooltip = ensureTooltip(canvas);
    if (tooltip) tooltip.hidden = true;
    if (state.hoverDate !== null) {
      state.hoverDate = null;
      drawChart(canvas, state.series, state.options, null);
    }
  };

  canvas.addEventListener("pointermove", (event) => {
    const state = chartState.get(canvas);
    if (!state?.layout?.points.length) return;
    const rect = canvas.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    let closest = state.layout.points[0];
    let minDistance = Math.abs(pointerX - closest.x);
    for (const point of state.layout.points) {
      const distance = Math.abs(pointerX - point.x);
      if (distance < minDistance) {
        minDistance = distance;
        closest = point;
      }
    }
    if (minDistance > 48) {
      hide();
      return;
    }
    if (state.hoverDate !== closest.date) {
      state.hoverDate = closest.date;
      drawChart(canvas, state.series, state.options, closest.date);
    }
    const tooltip = ensureTooltip(canvas);
    if (!tooltip) return;
    const formattedDate = fullDate.format(new Date(`${closest.date}T00:00:00Z`));
    tooltip.innerHTML = `
      <strong>${escapeHtml(formattedDate)}</strong>
      ${closest.note ? `<span class="chart-tooltip-note">${escapeHtml(closest.note)}</span>` : ""}
      ${closest.values.map((item) => `<div class="chart-tooltip-row"><i style="background:${escapeHtml(item.colour)}"></i><span>${escapeHtml(item.name)}</span><b>${escapeHtml(wholeNumber.format(Math.round(item.value)))}</b></div>`).join("")}
    `;
    tooltip.hidden = false;
    const left = Math.min(Math.max(10, closest.x + 14), Math.max(10, rect.width - tooltip.offsetWidth - 10));
    tooltip.style.left = `${closest.x > rect.width * 0.62 ? Math.max(10, closest.x - tooltip.offsetWidth - 14) : left}px`;
    tooltip.style.top = "12px";
  });

  canvas.addEventListener("pointerleave", hide);
}

export function renderLineChart(canvas, series, options = {}) {
  const layout = drawChart(canvas, series, options, null);
  chartState.set(canvas, { series, options, layout, hoverDate: null });
  bindTooltipHandlers(canvas);
}
