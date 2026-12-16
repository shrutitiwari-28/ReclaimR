import ScrollGradientReveal from "@/components/ui/scroll-gradient-reveal"

const settings = {
  beforeColor: "#F7F5EE",
  afterColor: "#143629",
  scrollLength: 2.4,
  waveHeight: 0.6,
  waveWidth: 0.28,
  wavePosition: 0.5,
  softness: 0.4,
  grain: 4,
  smoothness: 0.12,
  beforeText: "When a payment stalls,",
  beforeText2: "the clock starts ticking.",
  beforeTextColor: "#143629",
  beforeTextColor2: "rgba(20, 54, 41, 0.55)",
  afterText: "Know the RBI deadline.",
  afterText2: "Claim what you're owed.",
  afterTextColor: "#F7F5EE",
  afterTextColor2: "rgba(247, 245, 238, 0.62)",
  fontSize: 56,
  fontWeight: 500,
  fontFamily: "var(--font-display)",
  letterSpacing: "-0.03em",
}

export default function ScrollGradientRevealDemo(props: Partial<typeof settings>) {
  const s = { ...settings, ...props }
  return (
    <ScrollGradientReveal
      gradient={["#E6EFEA", "#B2CBBF", "#5F8D78", "#275340"]}
      {...s}
    />
  )
}
