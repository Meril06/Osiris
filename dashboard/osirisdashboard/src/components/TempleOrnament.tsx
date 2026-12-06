export function TempleCornerFiligree({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none select-none ${className}`}>
      {/* Top-left stepped temple corner */}
      <svg
        className="absolute top-2 left-2 h-4 w-4 text-[#D4AF37]/40"
        viewBox="0 0 16 16"
        fill="none"
      >
        <path d="M1 15V1H15" stroke="currentColor" strokeWidth="1" />
        <path d="M4 11V4H11" stroke="currentColor" strokeWidth="0.75" />
      </svg>
      {/* Top-right stepped temple corner */}
      <svg
        className="absolute top-2 right-2 h-4 w-4 text-[#D4AF37]/40"
        viewBox="0 0 16 16"
        fill="none"
      >
        <path d="M15 15V1H1" stroke="currentColor" strokeWidth="1" />
        <path d="M12 11V4H5" stroke="currentColor" strokeWidth="0.75" />
      </svg>
      {/* Bottom-left stepped temple corner */}
      <svg
        className="absolute bottom-2 left-2 h-4 w-4 text-[#D4AF37]/40"
        viewBox="0 0 16 16"
        fill="none"
      >
        <path d="M1 1V15H15" stroke="currentColor" strokeWidth="1" />
        <path d="M4 5V12H11" stroke="currentColor" strokeWidth="0.75" />
      </svg>
      {/* Bottom-right stepped temple corner */}
      <svg
        className="absolute bottom-2 right-2 h-4 w-4 text-[#D4AF37]/40"
        viewBox="0 0 16 16"
        fill="none"
      >
        <path d="M15 1V15H1" stroke="currentColor" strokeWidth="1" />
        <path d="M12 5V12H5" stroke="currentColor" strokeWidth="0.75" />
      </svg>
    </div>
  );
}

export function LotusDivider() {
  return (
    <div aria-hidden="true" className="flex items-center gap-4 my-2">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#D4AF37]/30 to-[#D4AF37]/50" />
      <svg
        className="h-5 w-8 text-[#D4AF37]/70 shrink-0"
        viewBox="0 0 32 20"
        fill="none"
      >
        <path
          d="M16 2C14.5 6.5 13.5 11 16 16C18.5 11 17.5 6.5 16 2Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M16 16C11.5 13 8.5 9.5 7 5.5C11 7 13.5 10.5 16 16Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path
          d="M16 16C20.5 13 23.5 9.5 25 5.5C21 7 18.5 10.5 16 16Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <path d="M4 17.5H28" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.6" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#D4AF37]/30 to-[#D4AF37]/50" />
    </div>
  );
}
