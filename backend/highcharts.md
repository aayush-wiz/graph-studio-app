Skip to content
You said:
all kind of charts in the high
 charts
ChatGPT said:
Highcharts supports a wide variety of chart types, organized into major families — line, area, bar, pie, scatter, etc. Here’s a complete categorized list 👇

🧭 Basic Charts
Line (type: 'line')

Spline ('spline') — smooth curved line

Area ('area')

Areaspline ('areaspline') — smoothed area

Column ('column')

Bar ('bar')

Pie ('pie')

Scatter ('scatter')

🔢 Advanced & Statistical Charts
Bubble ('bubble') — X, Y, and size data

Packed Bubble ('packedbubble') — clusters bubbles

Box Plot ('boxplot') — statistical spread

Error Bar ('errorbar')

Waterfall ('waterfall') — running totals

Funnel ('funnel')

Pyramid ('pyramid')

Histogram ('histogram')

Bell Curve ('bellcurve')

💹 Financial & Stock Charts (Highstock)
Candlestick ('candlestick')

OHLC ('ohlc')

Heikin Ashi ('heikinashi')

Hollow Candlestick

Flags / Annotations — for marking events

Volume-by-Price

🌍 Map & Geo Charts (Highmaps)
Map ('map')

Tilemap

Heatmap (Geo) — for density visualization

Flowmap — directional movement between regions

Map Bubble / Mapline / Map Area

🌀 Polar & Radial Charts
Polar Area / Line / Column (any type can be made polar with chart.polar: true)

Spider / Radar Chart — like polygon area

Gauge ('gauge') — circular dial

Solid Gauge ('solidgauge')

🔥 3D Charts (Highcharts 3D Module)
3D Column

3D Pie / Donut

3D Scatter

3D Bubble

🌈 Heat & Tree Charts
Heatmap ('heatmap') — intensity grid

Treemap ('treemap')

Sunburst ('sunburst')

Icicle ('icicle')

Treegraph — hierarchical tree nodes

🔗 Network & Relationship Charts
Network Graph ('networkgraph')

Dependency Wheel ('dependencywheel')

Sankey ('sankey') — flow diagrams

Organization Chart ('organization')

Arc Diagram

🧮 Mixed / Specialized Types
Timeline ('timeline')

XRange ('xrange') — Gantt-style range bars

Streamgraph ('streamgraph')

Vector Field ('vector')

Gauge + Speedometer combinations

⚙️ Dynamic / Animated Types
Dynamic Line / Spline — real-time data updates

Chart Race (animated bar chart)

Live Bubble / Network updates

Animated Area Growth / Fade-in effects

Custom Motion Path Animation (using Highcharts Motion plugin)

Would you like me to show you a visual gallery (preview of each chart type with short code snippets)?
I can generate a full list with chartType, exampleTitle, and animation ideas for each — perfect for building your Graph Studio or MotionGraphs panel.

You said:
yes
ChatGPT said:
Perfect 🔥

Here’s the full Highcharts Chart Type Gallery — organized visually + functionally, with:

🏷️ Chart Type Name

⚙️ type Value (for Highcharts config)

💡 Usage / Example

🎞️ Animation Ideas (great for MotionGraphs or Plot Control Panel)

🧭 BASIC CHARTS
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Line Chart	'line'	Trends over time	Line draw from left to right
Spline	'spline'	Smooth transitions	Curved grow animation
Area	'area'	Volume visualization	Fill grow animation
Areaspline	'areaspline'	Smooth area	Wave-like expansion
Column	'column'	Comparisons	Rising bars from bottom
Bar	'bar'	Horizontal comparison	Slide-in from left
Pie	'pie'	Proportions	Slice explosion or rotation
Scatter	'scatter'	XY distribution	Fade-in with bounce
🔢 STATISTICAL & ADVANCED
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Bubble	'bubble'	Multi-variable data	Bubbles float and resize
Packed Bubble	'packedbubble'	Clusters	Cluster expand/collapse
Box Plot	'boxplot'	Distributions	Vertical grow
Error Bar	'errorbar'	Uncertainty range	Bars stretch dynamically
Waterfall	'waterfall'	Cumulative data	Bars rise sequentially
Funnel	'funnel'	Conversion stages	Funnel flow transition
Pyramid	'pyramid'	Hierarchical	Invert funnel animation
Histogram	'histogram'	Frequency	Bars pulse per bin
Bell Curve	'bellcurve'	Normal distribution	Smooth reveal along X
💹 FINANCIAL (HIGHSTOCK)
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Candlestick	'candlestick'	Stock open/close	Flicker or rise/drop
OHLC	'ohlc'	Finance tracking	Bar flick transitions
Heikin Ashi	'heikinashi'	Smoothed stock	Continuous fade motion
Flags	'flags'	Events overlay	Drop-in labels
Volume by Price	'vbp'	Stock volume	Grow sideways
🌍 MAP & GEO (HIGHMAPS)
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Map	'map'	Region data	Color fade by value
Map Bubble	'mapbubble'	Geo + value	Bubbles expand
Heatmap	'heatmap'	Density	Pulse gradient colors
Tilemap	'tilemap'	Discrete grids	Tile flip effect
Flowmap	'flowmap'	Directional	Flow motion along path
🌀 POLAR / RADAR
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Polar Line	'line' + polar: true	Cyclic data	Circular draw
Radar / Spider	'area' + polar: true	Skills, scores	Web expand
Gauge	'gauge'	Dials	Needle sweep
Solid Gauge	'solidgauge'	Progress rings	Fill rotation
🔥 3D CHARTS (Requires 3D Module)
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
3D Column	'column' + 3D enabled	Depth comparisons	Rotate + lift
3D Pie	'pie' + 3D	Enhanced visuals	Slice rotation
3D Scatter	'scatter' + 3D	3D points	Zoom & orbit
3D Bubble	'bubble' + 3D	Depth bubble charts	Bubble float in 3D space
🌈 TREE & STRUCTURED DATA
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Treemap	'treemap'	Hierarchical space	Block morph
Sunburst	'sunburst'	Circular hierarchy	Radial expansion
Icicle	'icicle'	Hierarchy	Vertical drop
Treegraph	'treegraph'	Org/tree nodes	Node grow/expand
Heatmap	'heatmap'	Value density	Cell fade-in
🔗 NETWORK & RELATIONSHIP
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Network Graph	'networkgraph'	Connections	Nodes float apart
Sankey	'sankey'	Flow of energy/data	Stream flow motion
Dependency Wheel	'dependencywheel'	Circular relationships	Wheel rotation
Organization	'organization'	Company hierarchies	Top-down expand
Arc Diagram	'arcdiagram'	Links & arcs	Arcs draw over time
🧮 MISC / TIMELINE / SPECIAL
🏷️ Chart	⚙️ Type	💡 Use Case	🎞️ Animation Ideas
Timeline	'timeline'	Chronology	Slide-in nodes
XRange	'xrange'	Time spans	Bars extend horizontally
Streamgraph	'streamgraph'	Time-based layers	Wavy fluid animation
Vector	'vector'	Field directions	Arrow flow motion
🧠 CUSTOM ANIMATION EXAMPLES (Highcharts Motion Plugin)
Chart Race Animation: bars move based on value updates

Node Drift Animation: for network or bubble charts

Dynamic Path Animation: lines follow movement trajectories

Progressive Reveal: for storytelling or research visualization

Would you like me to:

📊 Generate a JSON config list (for your MotionGraphs component) — e.g.

[{ "type": "line", "name": "Line Chart", "category": "Basic" }, ...]
🧩 Or create a React preview grid (each card shows a chart demo + animation button)?

That will help integrate this into your Graph Studio or Storyborrd visual editor directly.




No file chosenNo file chosen
ChatGPT can make mistakes. Check important info.
