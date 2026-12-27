import { useState } from "react";
import { MapPinned } from "lucide-react";

// A schematic of the two approaches in the historical notice. All actual
// distances, travel times and post assignments are calculated in the workbench.
export function RouteDemo() {
  const [wrong, showWrong] = useState(false);
  return (
    <figure className={"routeDemo" + (wrong ? " compareRisk" : "")}>
      <div className="atlas">
        <div className="atlasCaption">
          <MapPinned />
          仲恺 · 海珠校区<span>路线示意</span>
        </div>
        <svg
          viewBox="0 0 700 446"
          className="district"
          role="img"
          aria-label="仲恺研考入校示意。自市二宫站出发，在志愿者岗向南转至西南门。误走北侧将到达不开放的北门。"
        >
          <defs>
            <pattern
              id="plotBlocks"
              width="134"
              height="94"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-10)"
            >
              <rect width="134" height="94" fill="#101d30" />
              <path
                d="M0 0H134V94H0ZM0 44H134M78 0V94"
                stroke="#2d405a"
                strokeWidth="2.4"
                fill="none"
              />
              <path
                d="M5 35V7H32V15H17V35ZM38 8H70V34H59V17H38ZM26 22H51V36H26ZM86 8H124V17H86ZM86 23H110V36H86ZM116 22H126V36H116ZM7 50H20V87H7ZM26 51H57V62H26ZM26 69H57V86H26ZM63 52H71V86H63ZM85 51H125V61H85ZM83 66H96V87H83ZM101 67H126V87H101Z"
                fill="#1a2a41"
                stroke="#243751"
                strokeWidth=".9"
              />
            </pattern>
            <pattern
              id="campusBlocks"
              width="91"
              height="76"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(9)"
            >
              <rect width="91" height="76" fill="#132e41" />
              <path
                fill="#203f55"
                stroke="#35556a"
                strokeWidth="1"
                d="M8 12H47V25H8ZM8 32H47V44H8ZM8 52H47V65H8ZM56 10H82V22H70V55H82V66H56Z"
              />
              <path
                stroke="#365368"
                d="M0 0H91V76"
                strokeWidth="3"
                fill="none"
              />
            </pattern>
            <radialGradient id="mapFalloff" r=".73">
              <stop offset=".44" stopColor="#08111d" stopOpacity="0" />
              <stop offset="1" stopColor="#060f1d" stopOpacity=".8" />
            </radialGradient>
            <linearGradient id="river" x2=".2" y2="1">
              <stop stopColor="#143c66" />
              <stop offset="1" stopColor="#123253" />
            </linearGradient>
            <filter id="pathGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
            <path id="coast" d="M-18 162 Q140 75 299 92 T727 182" />
            <path
              id="roads"
              d="M-10 242L175 194L303 146Q381 149 547 191L713 242 M-10 388L199 347L288 331L357 336L467 348L705 320 M132-35L175 194L201 358Q207 398 181 462 M576-34L547 191L562 297L645 459 M-10 309L190 282L303 263 M303 146L287 258L288 331L310 459 M430 346L412 460 M709 280L555 295"
            />
            <path
              id="directRoute"
              d="M190 282L198 338Q199 348 210 345L282 332Q289 331 297 332L357 336"
            />
            <path
              id="badRoute"
              d="M190 282L177 204Q175 195 184 191L296 149Q303 146 311 147L398 158"
            />
            <path id="startRoute" d="M77 298L190 282" />
          </defs>

          <rect width="700" height="446" fill="url(#plotBlocks)" />
          <use href="#coast" fill="none" stroke="#315678" strokeWidth="92" />
          <use
            href="#coast"
            fill="none"
            stroke="url(#river)"
            strokeWidth="86"
          />
          <use
            href="#coast"
            fill="none"
            stroke="#3e71a1"
            strokeDasharray="8 10"
            strokeWidth="1.4"
          />
          <text
            x="255"
            y="103"
            fill="#7296b8"
            transform="rotate(3 255 103)"
            letterSpacing="10"
            fontSize="14"
          >
            珠江
          </text>
          <path
            d="M-32 198L73 150L81 199L-10 225ZM597 222L705 252V280L601 291Z"
            fill="#174038"
            opacity=".78"
          />
          <use
            href="#roads"
            stroke="#0c1625"
            strokeWidth="12"
            fill="none"
            strokeLinejoin="round"
          />
          <use
            href="#roads"
            stroke="#354961"
            strokeWidth="7.5"
            fill="none"
            strokeLinejoin="round"
          />
          <use href="#roads" stroke="#435a75" strokeWidth="1" fill="none" />
          <path
            d="M320 167L525 199L537 284L459 329L315 315L303 276Z"
            fill="url(#campusBlocks)"
            stroke="#69a9d6"
            strokeOpacity=".78"
            strokeDasharray="5 5"
            strokeWidth="1.7"
          />
          <g transform="translate(456 259) rotate(10)">
            <rect
              x="-44"
              y="-32"
              width="88"
              height="64"
              rx="31"
              stroke="#2d6a72"
              fill="#143941"
              strokeWidth="5"
            />
            <rect
              x="-34"
              y="-21"
              width="68"
              height="42"
              rx="20"
              fill="none"
              stroke="#346775"
              strokeWidth="1.5"
            />
            <path
              d="M-21-16H21V16H-21ZM0-16V16"
              fill="none"
              stroke="#32716f"
              strokeWidth="1.5"
            />
          </g>
          <rect width="700" height="446" fill="url(#mapFalloff)" />
          <text
            x="420"
            y="257"
            fontWeight="600"
            fontSize="19"
            textAnchor="middle"
            letterSpacing="4"
            fill="#d1e9fa"
            stroke="#102237"
            strokeWidth="5"
            paintOrder="stroke"
          >
            海珠校区
          </text>
          <text
            x="102"
            y="409"
            transform="rotate(-11 102 409)"
            fontSize="14"
            letterSpacing="5"
            fill="#8da1bb"
          >
            仲恺路
          </text>
          <text
            x="621"
            y="190"
            transform="rotate(16 621 190)"
            fontSize="13"
            letterSpacing="3"
            fill="#719dc1"
          >
            滨江中路
          </text>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <g className="riskBranch" stroke="#ff805e">
              <use
                href="#badRoute"
                strokeWidth="11"
                opacity=".28"
                filter="url(#pathGlow)"
              />
              <use href="#badRoute" strokeWidth="5" strokeDasharray="9 10" />
            </g>
            <g stroke="#3a93ff">
              <use
                href="#startRoute"
                strokeWidth="14"
                filter="url(#pathGlow)"
                opacity=".8"
              />
              <use href="#startRoute" strokeWidth="7" />
              <path
                d="M119 288L125 291L121 296"
                stroke="white"
                strokeWidth="2.3"
              />
              <g className="goodBranch">
                <use
                  href="#directRoute"
                  strokeWidth="14"
                  filter="url(#pathGlow)"
                  opacity=".86"
                />
                <use href="#directRoute" strokeWidth="7" />
                <path
                  d="M247 335L253 338L249 343M310 329L315 333L310 337"
                  stroke="white"
                  strokeWidth="2.3"
                />
              </g>
            </g>
          </g>
          <g fontSize="17" fontWeight="650">
            <g transform="translate(77 298)">
              <rect
                x="-16"
                y="-16"
                width="32"
                height="32"
                rx="9"
                fill="#15a989"
                stroke="#b2fff1"
                strokeWidth="2"
              />
              <text textAnchor="middle" y="7" fill="white" fontSize="20">
                M
              </text>
              <text
                textAnchor="middle"
                y="44"
                fill="#d8eaff"
                stroke="#0d1e33"
                strokeWidth="5"
                paintOrder="stroke"
              >
                市二宫站
              </text>
            </g>
            <g transform="translate(190 282)">
              <circle r="27" fill="#439bff" opacity=".19" />
              <circle
                r="19"
                fill="#165bbf"
                stroke="#f1f8ff"
                strokeWidth="2.5"
              />
              <text textAnchor="middle" y="6" fill="white">
                P1
              </text>
              <rect
                x="27"
                y="-17"
                width="94"
                height="34"
                rx="9"
                fill="#102849"
                stroke="#5781b8"
                strokeWidth="1"
              />
              <text
                x="74"
                y="6"
                textAnchor="middle"
                fill="#dbebff"
                fontSize="16"
              >
                志愿者岗
              </text>
            </g>
            <g transform="translate(398 158)" className="riskDestination">
              <circle r="28" fill="#ff835d" opacity=".16" />
              <circle
                r="12"
                fill="#ec6347"
                stroke="#ffe0d9"
                strokeWidth="2.5"
              />
              <path
                d="M-5 0H5"
                stroke="white"
                strokeLinecap="round"
                strokeWidth="3"
              />
              <rect
                x="-77"
                y="-69"
                width="154"
                height="42"
                rx="12"
                fill="#3b2528"
                stroke="#df765a"
                strokeWidth="1.4"
              />
              <text y="-42" textAnchor="middle" fill="#ffa991">
                北门 · 限制通行
              </text>
              <path d="M0-27V-13" stroke="#f7997e" strokeWidth="1.6" />
            </g>
            <g transform="translate(357 336)" className="goodDestination">
              <circle
                r="42"
                stroke="#fadd68"
                strokeWidth="1"
                fill="#ffda32"
                fillOpacity=".07"
                strokeOpacity=".45"
              />
              <circle r="26" fill="#ffda32" opacity=".2" />
              <circle r="12" fill="#ffda32" stroke="#fff8cf" strokeWidth="3" />
              <rect
                x="30"
                y="-24"
                width="201"
                height="48"
                rx="12"
                fill="#ffda32"
              />
              <path d="M21 0L32-8V8Z" fill="#ffda32" />
              <path
                d="M48-2L57-11L66-2M57-10V10"
                stroke="#10223c"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <text x="79" y="6" fill="#10223c" fontWeight="750" fontSize="18">
                西南门 · 指定入口
              </text>
            </g>
          </g>
          <g transform="translate(651 54)">
            <circle r="25" fill="#0c1729" stroke="#ffffff33" strokeWidth="1" />
            <path d="M0-16L9 12L0 7L-9 12Z" fill="#ecf3ff" />
            <path d="M0-16L9 12L0 7Z" fill="#86adce" />
          </g>
        </svg>
      </div>
      <figcaption>
        <div className="demoSwitch" role="group" aria-label="切换路线示意">
          <button aria-pressed={!wrong} onClick={() => showWrong(false)}>
            <i />
            推荐路线
          </button>
          <button aria-pressed={wrong} onClick={() => showWrong(true)}>
            <i />
            误走路线
          </button>
        </div>
        <span aria-live="polite">
          {wrong ? "北门不供考生通行" : "在分岔前引导考生转向西南门"}
        </span>
      </figcaption>
    </figure>
  );
}
