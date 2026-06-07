export type GetStyleInfo = (resolved: {
  element: Element | null;
}) => {
  className: string | SVGAnimatedString;
  styles: Record<string, string> | null;
};

export function initDesignMode(_getStyleInfo: GetStyleInfo) {
  return () => {};
}
