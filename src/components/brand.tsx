import Image from "next/image";

export function BrandMark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[21px] font-bold tracking-tight text-white">
      <Image src="/icon.svg" alt="" width={36} height={36} unoptimized />
      TeamBoard
    </span>
  );
}

export function OrbitalSignal({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 540 360" fill="none">
      <defs>
        <radialGradient id="halo">
          <stop stopColor="#3267F5" stopOpacity=".6"/>
          <stop offset="1" stopColor="#3267F5" stopOpacity="0"/>
        </radialGradient>
        <linearGradient id="tile" x2=".85" y2="1">
          <stop stopColor="#79C9FF"/>
          <stop offset=".5" stopColor="#417EFF"/>
          <stop offset="1" stopColor="#214BCE"/>
        </linearGradient>
        <linearGradient id="rim" x2="1" y2=".7">
          <stop stopColor="white"/>
          <stop offset="1" stopColor="#79C9FF" stopOpacity=".45"/>
        </linearGradient>
      </defs>
      <ellipse cx="270" cy="180" rx="265" ry="180" fill="url(#halo)"/>
      <g stroke="#79C9FF" strokeOpacity=".42">
        <ellipse cx="270" cy="180" rx="242" ry="86" transform="rotate(-21 270 180)"/>
        <ellipse cx="270" cy="180" rx="216" ry="110" transform="rotate(24 270 180)" strokeDasharray="3 6"/>
        <ellipse cx="270" cy="180" rx="175" ry="125" transform="rotate(-39 270 180)" strokeOpacity=".24"/>
        <circle cx="270" cy="180" r="119" strokeOpacity=".2"/>
      </g>
      <g transform="rotate(-12 270 180)" stroke="url(#rim)" strokeWidth="1.5">
        <rect x="210" y="119" width="154" height="148" rx="34" fill="#2450B9" opacity=".55"/>
        <rect x="202" y="108" width="154" height="148" rx="34" fill="#3267F5" opacity=".7"/>
        <rect x="193" y="96" width="154" height="148" rx="34" fill="url(#tile)"/>
      </g>
      <g transform="translate(268 169) rotate(-12)" stroke="white" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-22-15h6Q2-16 24-34v68Q2 16-16 15h-6a15 15 0 0 1 0-30ZM-20 16l5 19h14l-6-18M35-14q12 14 0 28M46-24q20 24 0 48"/>
      </g>
      <path d="M-242 0a242 86 0 0 0 484 0" transform="translate(270 180) rotate(-21)" stroke="#79C9FF" strokeOpacity=".8"/>
      {[[59,217,7],[102,87,4],[385,63,7],[128,303,5],[476,145,5],[410,290,3]].map(([x,y,r]) => (
        <g key={x} fill="#79C9FF">
          <circle cx={x} cy={y} r={r * 2} opacity=".13"/>
          <circle cx={x} cy={y} r={r}/>
        </g>
      ))}
      <path d="M153 46v16m-8-8h16m260 155v20m-10-10h20M230 309v10m-5-5h10M83 151v10m-5-5h10" stroke="#EAF1FC" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}
