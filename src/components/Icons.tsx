interface IconProps {
  name: "play" | "pause" | "back" | "next" | "repeat" | "chat" | "home" | "shuffle";
  className?: string;
}

/** Simple inline icons so buttons are clearer for older listeners. */
export default function Icon({ name, className = "btn-icon" }: IconProps) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    width: "1.15em",
    height: "1.15em",
    "aria-hidden": true as const,
    focusable: false as const,
  };

  switch (name) {
    case "play":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M8 5.5v13l11-6.5L8 5.5z" />
        </svg>
      );
    case "pause":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M6 5h4v14H6V5zm8 0h4v14h-4V5z" />
        </svg>
      );
    case "back":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M11.5 6 5 12l6.5 6 1.4-1.4L8.8 13H19v-2H8.8l4.1-3.6L11.5 6z"
          />
        </svg>
      );
    case "next":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M12.5 6 11 7.4l4.1 3.6H5v2h10.1L11 16.6 12.5 18 19 12l-6.5-6z"
          />
        </svg>
      );
    case "repeat":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M7 7h9V4l4 4-4 4V9H7c-1.1 0-2 .9-2 2v2H3v-2c0-2.2 1.8-4 4-4zm10 10H8v3l-4-4 4-4v3h9c1.1 0 2-.9 2-2v-2h2v2c0 2.2-1.8 4-4 4z"
          />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M4 4h16v12H7l-3 3V4zm3 4v2h10V8H7zm0 4v2h7v-2H7z"
          />
        </svg>
      );
    case "home":
      return (
        <svg {...common}>
          <path fill="currentColor" d="M12 4 4 10.5V20h5v-5h6v5h5v-9.5L12 4z" />
        </svg>
      );
    case "shuffle":
      return (
        <svg {...common}>
          <path
            fill="currentColor"
            d="M10.6 9.4 9.2 8l2.5-2.5H8V4h7v7h-1.5V8.3L10.6 9.4zM14.8 14.6l1.4 1.4-2.5 2.5H17V20H10v-7h1.5v2.7l3.3-1.1zM4 4h2.5v2.5L4 9.1 5.4 10.5 10 5.9V4H4zm0 16h6v-1.5L5.4 13.5 4 14.9l2.5 2.6H4V20z"
          />
        </svg>
      );
    default:
      return null;
  }
}

export function BtnLabel({
  icon,
  children,
}: {
  icon: IconProps["name"];
  children: string;
}) {
  return (
    <span className="btn-label">
      <Icon name={icon} />
      <span>{children}</span>
    </span>
  );
}
