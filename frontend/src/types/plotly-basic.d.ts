declare module 'plotly.js-basic-dist' {
  export interface Config {
    responsive?: boolean
    editable?: boolean
    displaylogo?: boolean
    modeBarButtonsToRemove?: string[]
    toImageButtonOptions?: { format?: string; filename?: string }
  }

  export interface Layout {
    [key: string]: unknown
  }

  export interface Data {
    [key: string]: unknown
  }

  export interface PlotlyHTMLElement extends HTMLElement {}

  export interface PlotlyStatic {
    toImage: (node: HTMLElement, opts?: Record<string, unknown>) => Promise<string>
    [key: string]: unknown
  }
  const Plotly: PlotlyStatic
  export default Plotly
}
