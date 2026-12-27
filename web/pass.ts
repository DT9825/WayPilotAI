import QRCode from "qrcode";
import type { Card } from "../domain/model";

type Row = [label: string, value: string, emphasis?: boolean];

// Use only the published, single-recipient view. No draft or roster is available here.
export function passContent(card: Card) {
  const { info: f, task, recs } = card;
  const multi = !!card.multiGate;
  const main: Row[] = task
    ? [
        ["值守时间", task.shift, true],
        ["岗位位置", task.post.name, true],
        ["站位朝向", task.post.facing],
        ["负责来路", task.from],
        ["引导话术", task.speech],
        [
          "注意事项",
          [
            f.tips,
            "请扫码接收任务，到岗后再次扫码确认。应急联络方式见个人任务页。",
          ]
            .filter(Boolean)
            .join(" "),
        ],
      ]
    : [
        ["适用对象", f.audience],
        ["到场时间", f.arrival, true],
        [
          multi ? "就近入口" : "指定入口",
          multi
            ? recs?.length
              ? "按到达站点选门，扫码查看推荐路线"
              : "多门开放，请扫码核对最新入场指引"
            : card.gate.name,
          true,
        ],
        ["集合地点", f.where],
        ["入场凭证", f.credential],
        ["签到方式", f.checkin],
        ["注意事项", f.tips || "出发前请扫码核对最新入口和到场要求。"],
      ];
  return {
    role: task ? "志愿者任务卡" : "来宾导航卡",
    title: task ? task.post.id + "  /  " + task.name : f.title,
    subtitle: task ? f.title : f.campus,
    rows: main.filter((row) => row[1]?.trim()),
    notice: card.training
      ? "合成演练  ·  虚构场地，请勿用于现场导航"
      : card.sandbox
        ? "历史案例  ·  30 分钟体验，仅供演练"
        : "",
    action: task
      ? "扫码确认任务"
      : card.training
        ? "扫码查看演练卡"
        : "扫码查看导航",
    instruction: task
      ? "本卡仅限本人使用，请勿转发。"
      : "请以扫码后的最新入场信息为准。",
  };
}

const typeface = '"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
const font = (size: number, weight = 500) =>
  weight + " " + size + "px " + typeface;
const ink = "#10223c";
const blue = "#135ecb";
function wrap(ctx: CanvasRenderingContext2D, value: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const char of Array.from(value.trim().replace(/\s+/g, " "))) {
    if (line && ctx.measureText(line + char).width > width) {
      // Keep closing punctuation with the preceding character.
      const tail = /[，。；！？、）】》：,.!?]/.test(char)
        ? Array.from(line).at(-1)!
        : "";
      lines.push(line.slice(0, line.length - tail.length));
      line = tail;
    }
    line += char;
  }
  if (line) lines.push(line);
  return lines;
}
function chinaTime(stamp: number) {
  return new Date(stamp + 8 * 3600000)
    .toISOString()
    .slice(0, 16)
    .replace("T", "  ");
}

// Typeset once to measure every line, then paint at full print resolution.
// Integer QR modules and the full four-module quiet zone survive a PNG download.
export async function passImage(card: Card, link: string) {
  const info = passContent(card);
  const logo = new Image();
  logo.src = "/logo.svg";
  const options = { errorCorrectionLevel: "M" as const, margin: 4 };
  const modules = QRCode.create(link, options).modules.size + 8;
  const [qr] = await Promise.all([
    QRCode.toCanvas(link, {
      ...options,
      scale: Math.max(2, Math.floor(420 / modules)),
    }),
    logo.decode(),
    document.fonts.ready,
  ]);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const W = 1080,
    padding = 80,
    full = W - 2 * padding;
  const titleSize = info.title.length > 24 ? 48 : 58;
  ctx.font = font(titleSize, 750);
  const title = wrap(ctx, info.title, full);
  ctx.font = font(31);
  const subtitle = wrap(ctx, info.subtitle, full);
  const body = info.rows.map(([label, value, large]) => {
    const size = large ? 37 : 31,
      lineHeight = large ? 53 : 48;
    ctx.font = font(size, large ? 700 : 500);
    const lines = wrap(ctx, value, full - 194);
    return {
      label,
      lines,
      lineHeight,
      size,
      large,
      height: lines.length * lineHeight + 40,
    };
  });
  const header =
    202 +
    title.length * (titleSize + 18) +
    subtitle.length * 46 +
    (info.notice ? 76 : 0);
  const divider = header + 30 + body.reduce((h, row) => h + row.height, 0) + 20;
  const H = divider + 512;
  canvas.width = W;
  canvas.height = H;
  ctx.textBaseline = "middle";
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    r = 0,
  ) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (r && ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    weight = 500,
    color = ink,
  ) {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }
  box(0, 0, W, H, ink);
  box(30, 30, W - 60, H - 60, "#fff", 30);
  box(30, 30, W - 60, header - 30, ink);
  const glow = ctx.createRadialGradient(950, 105, 2, 950, 105, 710);
  glow.addColorStop(0, card.task ? "#214886" : "#135965");
  glow.addColorStop(1, ink);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, header);
  for (let x = 40; x < W; x += 56) box(x, 0, 1, header, "#ffffff0d");
  for (let y = 30; y < header; y += 56) box(0, y, W, 1, "#ffffff0d");
  ctx.drawImage(logo, padding, 59, 64, 64);
  text("引路人", 164, 93, 40, 750, "white");
  text("WayPilot AI", 305, 95, 32, 600, "#d4e4fb");
  box(728, 60, 272, 62, "#ffffff1a", 31);
  ctx.textAlign = "center";
  text(info.role, 864, 94, 31, 700, "white");
  ctx.textAlign = "left";
  let y = 168;
  for (const line of title) {
    text(line, padding, y + titleSize / 2, titleSize, 750, "white");
    y += titleSize + 18;
  }
  for (const line of subtitle) {
    text(line, padding, y + 21, 31, 500, "#c2d3e8");
    y += 46;
  }
  if (info.notice) {
    box(padding, y + 13, full, 62, "#ffda32", 13);
    text(info.notice, padding + 22, y + 45, 28, 700, ink);
  }
  y = header + 30;
  for (const row of body) {
    const start = y + 20 + row.lineHeight / 2;
    text(row.label, padding, start, 29, 600, "#586a82");
    row.lines.forEach((line, i) =>
      text(
        line,
        padding + 194,
        start + row.lineHeight * i,
        row.size,
        row.large ? 700 : 500,
        row.large ? blue : ink,
      ),
    );
    y += row.height;
    if (row !== body.at(-1)) box(padding, y, full, 2, "#e7ecf3");
  }
  for (let x = 54; x < W - 48; x += 22) box(x, divider, 12, 3, "#c8d3df");
  for (const x of [30, W - 30]) {
    ctx.beginPath();
    ctx.arc(x, divider, 23, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
  }
  const left = Math.round(W - padding - 200 - qr.width / 2);
  const top = Math.round(divider + 237 - qr.height / 2);
  box(left - 10, top - 10, qr.width + 20, qr.height + 20, "#dce4f0", 20);
  box(left - 7, top - 7, qr.width + 14, qr.height + 14, "white", 17);
  ctx.drawImage(qr, left, top);
  box(padding, divider + 85, 56, 8, card.task ? blue : "#008772", 4);
  text(info.action, padding, divider + 155, 43, 750);
  text(info.instruction, padding, divider + 221, 28, 500, "#445873");
  text("有效至（北京时间）", padding, divider + 306, 25, 500, "#697b94");
  text(chinaTime(card.expires), padding, divider + 350, 32, 700);
  text(
    "WAYPILOT  /  " + (card.task ? "STAFF" : "GUEST") + "     V" + card.version,
    padding,
    divider + 410,
    23,
    650,
    "#677f9a",
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("卡片生成失败，请使用桌面浏览器重试。")),
      "image/png",
    ),
  );
}
