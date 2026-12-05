export function EthereumDiamondIcon({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2L5.5 12.2L12 16L18.5 12.2L12 2Z" fill="#5B4FE0" />
      <path d="M12 2L18.5 12.2L12 16V2Z" fill="#7C72EB" />
      <path d="M12 17.4L5.5 13.6L12 22L18.5 13.6L12 17.4Z" fill="#463AC2" />
      <path d="M12 17.4L18.5 13.6L12 22V17.4Z" fill="#5B4FE0" />
    </svg>
  );
}

export function CheckIcon({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3.5 8.5L6.5 11.5L12.5 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EscrowIllustration() {
  return (
    <svg
      viewBox="0 0 420 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="hero-illustration-svg"
      role="img"
      aria-label="Ethereum smart contract escrow illustration"
    >
      {/* Soft ambient background shapes */}
      <circle cx="220" cy="176" r="138" fill="#EEF0FF" />
      <circle cx="332" cy="84" r="32" fill="#E3E0FF" />
      <circle cx="94" cy="272" r="24" fill="#E3E0FF" />

      {/* Smart contract document card */}
      <rect
        x="86"
        y="56"
        width="176"
        height="214"
        rx="18"
        fill="#FFFFFF"
        stroke="#D9D7F7"
        strokeWidth="2"
      />
      {/* Document header bar */}
      <rect x="110" y="84" width="74" height="10" rx="5" fill="#5B4FE0" />
      <rect x="110" y="106" width="126" height="8" rx="4" fill="#E5E7EB" />
      <rect x="110" y="124" width="104" height="8" rx="4" fill="#E5E7EB" />
      <rect x="110" y="142" width="118" height="8" rx="4" fill="#E5E7EB" />

      {/* Escrow checklist lines on document */}
      <circle cx="118" cy="178" r="8" fill="#DCFCE7" />
      <path
        d="M114.5 178L117 180.5L121.5 175.5"
        stroke="#16A34A"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="134" y="174" width="92" height="8" rx="4" fill="#CBD5E1" />

      <circle cx="118" cy="204" r="8" fill="#DBEAFE" />
      <path
        d="M114.5 204L117 206.5L121.5 201.5"
        stroke="#2563EB"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="134" y="200" width="76" height="8" rx="4" fill="#CBD5E1" />

      <circle cx="118" cy="230" r="8" fill="#EDE9FE" />
      <path
        d="M114.5 230L117 232.5L121.5 227.5"
        stroke="#5B4FE0"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="134" y="226" width="84" height="8" rx="4" fill="#CBD5E1" />

      {/* Floating Ethereum badge */}
      <g>
        <rect
          x="228"
          y="78"
          width="112"
          height="112"
          rx="24"
          fill="#FFFFFF"
          stroke="#D9D7F7"
          strokeWidth="2"
        />
        <circle cx="284" cy="134" r="40" fill="#F3F2FF" />
        <path
          d="M284 102L263 135.2L284 147.6L305 135.2L284 102Z"
          fill="#5B4FE0"
        />
        <path d="M284 102L305 135.2L284 147.6V102Z" fill="#7D73EC" />
        <path
          d="M284 152.2L263 139.8L284 167L305 139.8L284 152.2Z"
          fill="#463AC2"
        />
        <path d="M284 152.2L305 139.8L284 167V152.2Z" fill="#5B4FE0" />
      </g>

      {/* Handshake / Buyer-to-Seller trust pill */}
      <rect
        x="156"
        y="236"
        width="190"
        height="68"
        rx="16"
        fill="#FFFFFF"
        stroke="#D9D7F7"
        strokeWidth="2"
      />
      {/* Left hand / buyer node */}
      <circle cx="192" cy="270" r="16" fill="#EDE9FE" />
      <circle cx="192" cy="266" r="5" fill="#5B4FE0" />
      <path
        d="M183 279C185 274.5 188 273 192 273C196 273 199 274.5 201 279"
        stroke="#5B4FE0"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Handshake bridge */}
      <path
        d="M216 270H286"
        stroke="#C7C3F6"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="5 5"
      />
      <circle cx="251" cy="270" r="15" fill="#5B4FE0" />
      <path
        d="M244 270.5L248.5 275L258 265.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Right hand / seller node */}
      <circle cx="310" cy="270" r="16" fill="#DCFCE7" />
      <circle cx="310" cy="266" r="5" fill="#16A34A" />
      <path
        d="M301 279C303 274.5 306 273 310 273C314 273 317 274.5 319 279"
        stroke="#16A34A"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
