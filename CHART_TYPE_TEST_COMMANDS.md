# Highcharts Chart Type Test Commands

Use these commands to test all the new chart types we've implemented. Copy and paste them into the Graph Studio chat interface.

## 🔍 Debugging

**Console Logging**: All backend responses are now logged to the browser console (F12 → Console tab). You'll see:
- 🟡 Frontend Request to Backend - What's being sent
- 🟣 Backend HTTP Response - What's received via HTTP
- 🟢 WebSocket Response Received - What's received via WebSocket (if streaming)
- 🔵 Backend Graph Generation Response - Processed response
- 📊 Highcharts Plot - Backend Response - Data being rendered
- 📈 Resolved Chart Type - Final chart type after normalization

## 📋 Quick Reference

| Chart Type | Test Command Keyword | Status |
|------------|---------------------|--------|
| Histogram | "histogram" | ✅ Working |
| Spline | "spline" or "smooth" | ✅ Working |
| Area | "area chart" | ✅ Working |
| Area Spline | "area spline" | ✅ Working |
| Bubble | "bubble chart" | ✅ Working |
| Gauge | "gauge" | ✅ Working |
| Solid Gauge | "solid gauge" | ✅ Working |
| Waterfall | "waterfall" | ✅ Working |
| Funnel | "funnel" | ✅ Working |
| Pyramid | "pyramid" | ✅ Working |
| Treemap | "treemap" | ✅ Working |
| Sunburst | "sunburst" | ✅ Working |
| Sankey | "sankey" or "flow" | ✅ Working |
| Network Graph | "network graph" | ✅ Working |
| Timeline | "timeline" | ✅ Working |
| XRange | "xrange" or "gantt" | ✅ Working |
| Streamgraph | "streamgraph" | ✅ Working |
| Vector | "vector chart" | ✅ Working |

## 📊 Basic Charts

### Line Chart
```
Create a line chart showing sales over time: Jan: 120, Feb: 135, Mar: 145, Apr: 160, May: 175, Jun: 190. Title: Monthly Sales Trend
```

### Spline Chart (Smooth Curved Line)
```
Create a smooth spline chart for temperature data: Monday: 22, Tuesday: 24, Wednesday: 26, Thursday: 23, Friday: 25, Saturday: 27, Sunday: 24. Title: Weekly Temperature
```

### Area Chart
```
Show revenue growth as an area chart: Q1: 50000, Q2: 65000, Q3: 72000, Q4: 88000. Title: Quarterly Revenue
```

### Area Spline Chart
```
Create an area spline chart for website traffic: Week 1: 1200, Week 2: 1500, Week 3: 1800, Week 4: 2100, Week 5: 2400. Title: Website Traffic Growth
```

### Column Chart
```
Create a column chart comparing product sales: Product A: 450, Product B: 320, Product C: 580, Product D: 290. Title: Product Sales Comparison
```

### Bar Chart (Horizontal)
```
Show employee count by department as a horizontal bar chart: Engineering: 45, Sales: 32, Marketing: 28, HR: 15, Finance: 22. Title: Department Sizes
```

### Pie Chart
```
Create a pie chart showing market share: Company A: 35%, Company B: 28%, Company C: 22%, Company D: 15%. Title: Market Share Distribution
```

### Scatter Plot
```
Create a scatter plot with these data points: (10, 20), (15, 25), (20, 30), (25, 35), (30, 40), (35, 45). Title: Correlation Analysis
```

## 📈 Statistical & Advanced Charts

### Histogram
```
Create a histogram of the following values with about 10 bins: 12, 42, 28, 19, 31, 17, 23, 29, 35, 41, 16, 24, 22, 37, 30. Title: Value Distribution
```

### Bubble Chart
```
Create a bubble chart with: Product A (x: 10, y: 20, size: 50), Product B (x: 15, y: 25, size: 80), Product C (x: 20, y: 30, size: 60), Product D (x: 25, y: 35, size: 90). Title: Product Performance
```

### Box Plot
```
Create a box plot for test scores across 5 classes: Class A: [65, 70, 75, 80, 85], Class B: [60, 68, 72, 78, 82], Class C: [70, 75, 80, 85, 90]. Title: Test Score Distribution
```

### Waterfall Chart
```
Create a waterfall chart showing profit breakdown: Starting: 1000, Revenue: +5000, Costs: -2000, Taxes: -500, Final: 3500. Title: Profit Analysis
```

### Funnel Chart
```
Create a funnel chart for sales pipeline: Leads: 1000, Qualified: 600, Proposals: 300, Closed: 150. Title: Sales Funnel
```

### Pyramid Chart
```
Create a pyramid chart for age distribution: 0-18: 25%, 19-35: 30%, 36-50: 20%, 51-65: 15%, 65+: 10%. Title: Population Age Distribution
```

## 🎯 Polar/Radial Charts

### Gauge Chart
```
Create a gauge chart showing performance at 75 out of 100. Title: Performance Score
```

### Solid Gauge Chart
```
Create a solid gauge chart showing completion at 68%. Title: Project Completion
```

## 🌳 Tree & Structured Charts

### Treemap
```
Create a treemap showing department budgets: Engineering: 500K (parent: Total), Sales: 300K (parent: Total), Marketing: 200K (parent: Total). Title: Budget Allocation
```

### Sunburst Chart --check
```
Create a sunburst chart for organizational structure: Company -> Division A (40%), Division B (35%), Division C (25%). Title: Organizational Structure
```

## 🔗 Network & Relationship Charts

### Sankey Diagram --check
```
Create a Sankey diagram showing energy flow: Source A -> Process 1 (50), Source B -> Process 1 (30), Source A -> Process 2 (20), Process 1 -> Output (80), Process 2 -> Output (20). Title: Energy Flow
```

### Network Graph --check
```
Create a network graph showing connections between nodes: Node A connects to Node B and Node C, Node B connects to Node D, Node C connects to Node D and Node E. Title: Network Connections
```

### Dependency Wheel --check
```
Create a dependency wheel showing module dependencies: Module A depends on B and C, Module B depends on D, Module C depends on D and E. Title: Module Dependencies
```

### Organization Chart --check
```
Create an organization chart: CEO -> VP Engineering and VP Sales, VP Engineering -> Manager A and Manager B, VP Sales -> Manager C. Title: Company Hierarchy
```

## 📅 Timeline & Special Charts

### Timeline Chart --check not displaying properly overflowing
```
Create a timeline chart showing project milestones: Phase 1 (Jan 1 - Jan 15), Phase 2 (Jan 16 - Feb 1), Phase 3 (Feb 2 - Feb 20). Title: Project Timeline
```

### XRange Chart (Gantt-style) --check not displaying properly overflowing
```
```
Create an XRange chart for task scheduling: Task A (Day 1-5), Task B (Day 3-8), Task C (Day 6-12), Task D (Day 10-15). Title: Project Schedule
```

### Streamgraph --check not working empty chart
```
Create a streamgraph showing category trends over time: Category A: [10, 15, 20, 25], Category B: [5, 8, 12, 18], Category C: [8, 10, 15, 20]. Title: Category Trends
```

### Vector Chart --check not working empty chart
```
Create a vector chart showing directional data: Point 1 (x: 0, y: 0, dx: 5, dy: 3), Point 2 (x: 2, y: 2, dx: 3, dy: 4), Point 3 (x: 4, y: 1, dx: 4, dy: 2). Title: Vector Field
```

## 🔥 Advanced Charts

### Heatmap
```
Create a heatmap showing correlation matrix: Row A vs Col A: 1.0, Row A vs Col B: 0.6, Row B vs Col A: 0.6, Row B vs Col B: 1.0. Title: Correlation Heatmap
```

### Bell Curve --check not working
```
Create a bell curve (normal distribution) with mean 50 and standard deviation 10. Title: Normal Distribution
```

## 💹 Financial Charts

### Candlestick Chart --check not working
```
Create a candlestick chart for stock prices: Day 1 (open: 100, high: 110, low: 95, close: 105), Day 2 (open: 105, high: 115, low: 100, close: 112), Day 3 (open: 112, high: 120, low: 108, close: 118). Title: Stock Price Movement
```

### OHLC Chart --check not working
```
Create an OHLC chart: Day 1 (open: 50, high: 55, low: 48, close: 52), Day 2 (open: 52, high: 58, low: 50, close: 56), Day 3 (open: 56, high: 60, low: 54, close: 58). Title: Price Data
```

## 🎨 Combination Examples

### Multiple Series Line Chart
```
Create a line chart with multiple series: Series A: [10, 15, 20, 25, 30], Series B: [5, 12, 18, 22, 28], Series C: [8, 14, 19, 24, 29]. Title: Multi-Series Comparison
```

### Stacked Area Chart --not working
```
Create a stacked area chart: Category A: [10, 15, 20], Category B: [5, 8, 12], Category C: [3, 6, 9]. Title: Stacked Categories Over Time
```

---

## 📝 Notes

- All commands should work with the current implementation
- The backend will automatically detect the chart type from your description
- You can specify the chart type explicitly if needed: "Create a [chart type] showing..."
- Some charts may require specific data formats - the backend will handle conversion
- Check the browser console (F12) to see the backend response and data structure

