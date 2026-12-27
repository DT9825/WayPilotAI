import type { EventData, XY, Leg, Place, Post } from "./model";
import { assess, buildInsights } from "./space";
import { solve } from "./solver";
export const historical =
  "【历史案例 · 根据校方赴考须知摘编】2026年12月20日，仲恺农业工程学院2027年研究生招生考试，考点在广州市海珠区仲恺路501号海珠校区，非白云校区。考生仅限海珠校区正门（地图西南门）入校，滨江路北门等其他校门不供考生通行。请至少提前一小时抵达教学楼考场封闭区外围，持本人准考证和有效居民身份证，手机存放在教学楼架空层，排队安检。可从地铁市二宫站、海印桥南公交站或仲恺路公交站前往。";
export const transit =
  "12月20日广州马拉松海珠区管制时段内，11路从广州火车东站往大元帅府方向缩短线路，原方案中的仲恺路站受影响，其他线路另行核实。";
export const example =
  "广州市高校开放日参观通知（单门管控示例）\n本次参观位于广州市中山大学广州校区南校园，外校访客仅从南门进入，请勿前往北门。请于活动日 09:00 前抵达南门外集合，持身份证和预约二维码，在门口服务台签到。建议从中大地铁站或中山大学公交站步行前往。志愿者值守时间 08:00—09:30，安排 2 名志愿者、1 块指示牌。";
export const multiGateExample =
  "2027 粤港澳高校空间智能学术年会通知（无固定校门 · 多门分流示例）\n本次学术年会在广州市广东工业大学（大学城校区）大讲堂举办，各开放校门均可通行。请参会嘉宾与外校师生于活动日 09:00 前抵达大讲堂前厅，凭参会确认短信或校园邀请码签到入场。可乘地铁至大学城南站，或乘大学城公交专线、自驾前往。迎宾引导时段 08:00—09:15，安排 2 名志愿者、1 块指示牌。";
export function fixture(e: EventData) {
  const point = (
    id: string,
    name: string,
    x: number,
    y: number,
    kind: Place["kind"] = "gate",
  ): Place => ({
    id,
    name,
    xy: [x, y],
    address: "虚构场地",
    source: "合成算例",
    kind,
  });
  const gate = point("g", "海岚大学南门", 54, 21),
    wrong = point("w", "海岚大学东门", 83, 17);
  const origins = [
    point("west", "西站", 9, 48, "bus"),
    point("north", "公交北站", 13, 68, "bus"),
    point("south", "公交南站", 24, 91, "bus"),
    point("metro", "地铁 A 口", 91, 80, "metro"),
    point("parking", "停车场", 64, 92, "parking"),
  ];
  const make = (
    from: Place,
    to: Place,
    s: number | null,
    m: number | null,
    ...points: XY[]
  ): Leg => ({
    from: from.id,
    to: to.id,
    s,
    m,
    path: [from.xy, ...points, to.xy],
    time: Date.now(),
    status: s == null ? "missing" : "valid",
    source: "合成算例",
  });
  const junctions: XY[] = [
    [25, 44],
    [32, 66],
    [32, 66],
    [78, 63],
    [62, 78],
  ];
  const posts: Post[] = [
    "西站东侧路口",
    "公交交汇路口",
    "地铁出口分岔",
    "停车场出口",
  ].map((name, i) => ({
    name,
    id: ["P1", "P2", "P3", "S1"][i],
    xy: junctions[[0, 1, 3, 4][i]],
    origins: [["west"], ["north", "south"], ["metro"], ["parking"]][i],
    facing: ["面向西站", "面向南北公交来客", "面向地铁 A 口", "面向停车场出口"][
      i
    ],
    rule: i ? "normal" : "lock",
    verified: false,
  }));
  const routes = origins.map((o, i) => {
    const j = junctions[i];
    const dS = [660, 720, 780, 540, 600][i],
      dM = [820, 900, 975, 680, 750][i];
    const vS = [null, 420, 480, 480, 600][i],
      vM = [null, 530, 600, 610, 750][i];
    const fS = [600, 540, 540, 960, 360][i],
      fM = [750, 680, 680, 1200, 450][i];
    const direct = make(
      o,
      gate,
      dS,
      dM,
      ...([
        ...(i === 2 ? [[30, 80]] : []),
        j,
        ...(i === 0
          ? [[56, 37]]
          : i === 4
            ? [[60, 56]]
            : i === 3
              ? [[60, 56]]
              : [[58, 56]]),
        [56, 37],
      ] as XY[]),
    );
    const via = make(o, wrong, vS, vM, j, [80, 39]);
    const r = assess(
      o,
      { ...direct, status: "review" },
      wrong,
      via,
      make(wrong, gate, fS, fM, [66, 12]),
    );
    return {
      ...r,
      direct,
      split: j,
      extra: vS === null ? null : vS + fS - dS,
      extraM: vM === null ? null : vM + fM - dM,
      reason: i ? "" : "缺少误到路线",
    };
  });
  Object.assign(e, {
    travel: "walk",
    facts: {
      ...e.facts,
      title: "海岚大学校园创新赛",
      city: "海岚市",
      campus: "海岚大学",
      gate: "南门",
      wrong: "东门",
      audience: "外校选手",
      arrival: "活动日 08:00 前",
      where: "南门",
      credential: "参赛证",
      checkin: "入校后到创新楼签到",
      shift: "07:20—08:10",
    },
    gate,
    wrong,
    gates: [gate, wrong],
    origins,
    options: origins,
    posts,
    routes,
    phase: "review",
    solution: solve(posts, routes, e.resources),
  });
  e.insight = buildInsights(e);
}
