import "./setup";
import {
  mergeThemes,
  defaultMarkdownTheme,
  darkMarkdownTheme,
  minimalMarkdownTheme,
} from "../theme";

describe("darkMarkdownTheme", () => {
  it("is a complete theme with the same shape as the default", () => {
    expect(Object.keys(darkMarkdownTheme).sort()).toEqual(
      Object.keys(defaultMarkdownTheme).sort(),
    );
    expect(Object.keys(darkMarkdownTheme.colors).sort()).toEqual(
      Object.keys(defaultMarkdownTheme.colors).sort(),
    );
  });

  it("uses dark surfaces and light text", () => {
    expect(darkMarkdownTheme.colors.surface).toBe("#151735");
    expect(darkMarkdownTheme.colors.text).toBe("#e4e6fa");
    expect(darkMarkdownTheme.colors.text).not.toBe(
      defaultMarkdownTheme.colors.text,
    );
  });

  it("inherits non-color tokens (spacing, fonts) from the default", () => {
    expect(darkMarkdownTheme.spacing).toEqual(defaultMarkdownTheme.spacing);
    expect(darkMarkdownTheme.fontSizes).toEqual(defaultMarkdownTheme.fontSizes);
  });

  it("works as a base for mergeThemes", () => {
    const result = mergeThemes(darkMarkdownTheme, { colors: { link: "#fff" } });
    expect(result.colors.link).toBe("#fff");
    expect(result.colors.surface).toBe("#151735");
  });
});

const luminance = (hex: string): number => {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

describe.each([
  ["default", defaultMarkdownTheme],
  ["dark", darkMarkdownTheme],
])("%s theme contrast", (_name, theme) => {
  const { colors } = theme;
  const tokens = Object.values(colors.codeTokenColors ?? {});

  it.each([
    ["text", colors.text, colors.surface],
    ["heading", colors.heading, colors.surface],
    ["muted text", colors.textMuted, colors.surface],
    ["link", colors.link, colors.surface],
    ["link in a table row", colors.link, colors.tableRowOdd],
    ["code", colors.code, colors.codeBackground],
    ["code language", colors.codeLanguage, colors.codeBackground],
    ["table header", colors.tableHeaderText, colors.tableHeader],
    ["highlighted text", colors.text, colors.highlight],
    // List markers and the triangle of a details block draw in the accent.
    ["list marker", colors.accent, colors.surface],
    ...Object.entries(colors.alerts ?? {}).map(([kind, color]) => [`${kind} alert title`, color, colors.surfaceLight]),
    ...tokens.map((token, index) => [`code token ${index}`, token, colors.codeBackground]),
  ])("%s has a contrast of 4.5:1 or more", (_role, foreground, background) => {
    expect(contrast(foreground!, background!)).toBeGreaterThanOrEqual(4.5);
  });

  it("has a color for each of the 7 code token types", () => {
    expect(tokens.length).toBeGreaterThanOrEqual(7);
  });
});

describe("mergeThemes", () => {
  it("returns base theme when partial is undefined", () => {
    expect(mergeThemes(defaultMarkdownTheme)).toBe(defaultMarkdownTheme);
  });

  it("overrides a single color", () => {
    const result = mergeThemes(defaultMarkdownTheme, { colors: { text: "#ff0000" } });
    expect(result.colors.text).toBe("#ff0000");
    expect(result.colors.link).toBe(defaultMarkdownTheme.colors.link);
  });

  it("overrides nested spacing values", () => {
    const result = mergeThemes(defaultMarkdownTheme, { spacing: { xs: 10 } });
    expect(result.spacing.xs).toBe(10);
    expect(result.spacing.m).toBe(defaultMarkdownTheme.spacing.m);
  });

  it("overrides fontSizes partially", () => {
    const result = mergeThemes(defaultMarkdownTheme, { fontSizes: { h1: 40 } });
    expect(result.fontSizes.h1).toBe(40);
    expect(result.fontSizes.m).toBe(defaultMarkdownTheme.fontSizes.m);
  });

  it("overrides fontFamilies partially", () => {
    const result = mergeThemes(defaultMarkdownTheme, { fontFamilies: { mono: "Fira Code" } });
    expect(result.fontFamilies.mono).toBe("Fira Code");
    expect(result.fontFamilies.regular).toBe(defaultMarkdownTheme.fontFamilies.regular);
  });

  it("overrides borderRadius partially", () => {
    const result = mergeThemes(defaultMarkdownTheme, { borderRadius: { s: 0 } });
    expect(result.borderRadius.s).toBe(0);
    expect(result.borderRadius.m).toBe(defaultMarkdownTheme.borderRadius.m);
  });

  it("overrides headingWeight", () => {
    const result = mergeThemes(defaultMarkdownTheme, { headingWeight: "900" });
    expect(result.headingWeight).toBe("900");
  });

  it("preserves base headingWeight when partial is undefined", () => {
    const base = { ...defaultMarkdownTheme, headingWeight: "700" as const };
    const result = mergeThemes(base, { colors: { text: "#000" } });
    expect(result.headingWeight).toBe("700");
  });

  it("overrides showCodeLanguage", () => {
    const result = mergeThemes(defaultMarkdownTheme, { showCodeLanguage: true });
    expect(result.showCodeLanguage).toBe(true);
  });

  it("merges codeTokenColors", () => {
    const result = mergeThemes(defaultMarkdownTheme, {
      colors: { codeTokenColors: { keyword: "#ff0000" } },
    });
    expect(result.colors.codeTokenColors?.keyword).toBe("#ff0000");
    expect(result.colors.codeTokenColors?.string).toBe(
      defaultMarkdownTheme.colors.codeTokenColors?.string,
    );
  });

  it("works with minimal theme as base", () => {
    const result = mergeThemes(minimalMarkdownTheme, { colors: { text: "#111" } });
    expect(result.colors.text).toBe("#111");
    expect(result.spacing.xs).toBe(0);
  });

  it("does not mutate the base theme", () => {
    const originalText = defaultMarkdownTheme.colors.text;
    mergeThemes(defaultMarkdownTheme, { colors: { text: "#000" } });
    expect(defaultMarkdownTheme.colors.text).toBe(originalText);
  });

  it("returns a new object reference", () => {
    const result = mergeThemes(defaultMarkdownTheme, { colors: { text: "#000" } });
    expect(result).not.toBe(defaultMarkdownTheme);
  });
});
