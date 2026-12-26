import type { Mood } from "../types";

const MOUTHS: Record<Mood, string> = {
  content: "M49 77 Q60 87 71 77",
  unsure: "M51 80 Q60 82 69 79",
  anxious: "M51 82 Q60 77 69 82",
  upset: "M50 84 Q60 74 70 84",
};

const BROWS: Record<Mood, [string, string]> = {
  content: ["M40 50 Q46 47 52 50", "M68 50 Q74 47 80 50"],
  unsure: ["M40 50 Q46 47 52 49", "M68 48 Q74 45 80 48"],
  anxious: ["M40 51 Q46 47 52 46", "M68 46 Q74 47 80 51"],
  upset: ["M40 47 Q46 48 52 51", "M68 51 Q74 48 80 47"],
};

const DESCRIPTIONS: Record<Mood, string> = {
  content: "looking content",
  unsure: "looking unsure",
  anxious: "looking worried",
  upset: "looking upset",
};

export function MargaretAvatar({ mood = "content", className = "" }: { mood?: Mood; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={`Margaret, ${DESCRIPTIONS[mood]}`} className={`rounded-full ${className}`}>
      <circle cx="60" cy="60" r="60" fill="#dfe8ee" />
      <path d="M18 120 Q22 96 60 96 Q98 96 102 120 Z" fill="#6f8b9e" />
      <path d="M50 92 h20 v10 q-10 8 -20 0 Z" fill="#e9c4ab" />
      <g fill="#e7e4de">
        <circle cx="60" cy="33" r="21" />
        <circle cx="38" cy="43" r="15" />
        <circle cx="82" cy="43" r="15" />
        <circle cx="33" cy="60" r="11" />
        <circle cx="87" cy="60" r="11" />
      </g>
      <ellipse cx="60" cy="64" rx="27" ry="32" fill="#f3d3bd" />
      <path d="M35 50 Q46 34 60 38 Q74 34 85 50 Q76 42 60 44 Q44 42 35 50" fill="#e7e4de" />
      <g fill="none" stroke="#8b7f76" strokeWidth="2.4" strokeLinecap="round">
        <path d={BROWS[mood][0]} />
        <path d={BROWS[mood][1]} />
      </g>
      <g fill="#3c4a4f">
        <circle cx="47" cy="60" r="2.6" />
        <circle cx="73" cy="60" r="2.6" />
      </g>
      <g fill="none" stroke="#3f6078" strokeWidth="1.8">
        <circle cx="47" cy="60" r="9" />
        <circle cx="73" cy="60" r="9" />
        <path d="M56 59 Q60 56 64 59" />
      </g>
      <g fill="#e9a893" opacity="0.5">
        <circle cx="41" cy="74" r="5" />
        <circle cx="79" cy="74" r="5" />
      </g>
      <path d={MOUTHS[mood]} fill="none" stroke="#a2574a" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
