Bring static data to life with an animated chart
Posted by Pawel Fus | 2 comments

Post categories:
8 minutes read
 Share on Twitter, LinkedIn

Bring static data to life with an animated chart
Animated charts can be very effective for telling a data-story in an engaging way, and a neat trick for making static data look more like live data. In this article, we will show you how to create an animated chart from a static data set. When we are done, the chart will work like the one below (click the “Start” button to run the animation):



Let’s have a look at how this was made:

1. Create a basic interactive chart
Let’s start by creating a basic interactive chart. Our data source will be a daily updated dataset on the infections and deaths caused by the COVID-19 virus worldwide.

To create a chart, we simply need to fetch the data then map it to Highcharts’ input format. Here is a simple snippet to do that:

const globalData = [];
let chart;
// Fetch data:
fetch('https://pomber.github.io/covid19/timeseries.json')
  .then(response => response.json())
  .then(data => {
    parseData(data);
    createChart();
  });
function parseData(data) {
  Highcharts.objectEach(
    data,
    // Prepare Highcharts data-format:
    // series: [{
    //   data: [ [x, y], [x, y], ..., [x, y]]
    // }]
    (countryData, country) => globalData.push({
      name: country,
      data: countryData.map(p => [Date.parse(p.date), p.confirmed])
    })
  );
}
function createChart() {
  chart = Highcharts.chart('container', {
    title: {
      text: 'Confirmed cases per country'
    },
    xAxis: {
      type: 'datetime'
    },
    yAxis: {
      title: ''
    },
    series: globalData
  });
}
The static chart looks like the following:



Even though our chart is interactive and displays all the data, it is not yet an optimal visualization:

Overloaded with data: showing all 180+ countries at the same time not only could easily decrease your browser’s performance but also leave the audience confused.
Readability: the US data is the only one visible on the chart, as the US has the biggest number of cases, whereas all the other countries’ cases are barely visible on the chart.
Design: it’s a bit plain, titles are missing, and tooltips are not helpful as they could be.
A little boring: does not tell a clear story.
Let’s improve this chart by tweaking the design and use some animation.

Improving the chart’s design
To make a compelling chart it is important to think about how the chart’s elements are designed, such as the styling of the title, the position of the legend, and of course use a reasonable amount of data on the chart to help the audience to get the best insights, there is no rule, just use common sense. The chart below is a design update of the previous chart:



You can tell that this chart is way better than the previous one. First of all, only the 8 top countries with confirmed cases are represented; this will allow the audience to better digest the information and get better insights by comparing 8 countries instead of 180+ countries. The second thing to notice is that the title is on the left side to give more room to the exponential progress of the data on the right side, and to the positioning of the legend. By the way, the legend also helps the audience to associate each country with the right series.
Let’s take a look at the different Highcharts features and options used to achieve this improvement:

Use the floating option to move freely your chart.title and chart.subtitle around the chart.
Use the following setting legend.layout='proximate' to render legend items as close as possible to the last point in the data set.
Set up the tooltip option to true tooltip.split=true to display an individual tooltip for each series, this will help the audience to find out when series-crossing have happened.
Ok, now our chart looks much better. Animation next!

3. Make the chart animated
The third and final step is to make our chart an animated chart. This can be achieved in a few steps:

Adding GUI to allow the audience to start/stop/replay the chart.
Preparing dataset to be updated every x-milliseconds.
Live updating.
1. GUI
Remark
I will not explain HTML & CSS in the demo here; you can find related code in HTML and CSS tabs in the jsFiddle demo below.

First, we need to define the following options in the code:

let duration = 500; // Determines how long the animation between new points should be take
let startIterator = 1; // Determines how many points will be rendered on chart's init
let currentIterator = startIterator;
let maxIterator = 1;

let guiButton = document.getElementById('start');
let guiButtonState = 'Start';
let intervalId;
Then create initEvents() method to manage the GUI:

function initEvents() {
  guiButton.addEventListener('click', function() {
    if (guiButtonState === 'Stop') {
      // User clicked "Stop" -> stop animation and allow to resume
      intervalId = clearInterval(intervalId);
      guiButton.innerText = guiButtonState = 'Resume';
    } else {
      // If animation has finished, recreate chart
      if (guiButtonState === 'Restart') {
        createChart();
      }
      guiButton.innerText = guiButtonState = 'Stop';
      // Start animation:
      redrawChart(iterator += 1);
      intervalId = setInterval(function() {
        // If we reached last available point, stop animation:
        if (iterator === maxIterator) {
          intervalId = clearInterval(intervalId);
          iterator = startIterator;
          guiButton.innerText = guiButtonState = 'Restart';
        } else {
          redrawChart(iterator += 1);
        }
      }, duration);
    }
  });
}
And now attach events:

// Fetch data:
fetch('https://pomber.github.io/covid19/timeseries.json')
  .then(response => response.json())
  .then(data => {
    parseData(data);
    createChart();
    initEvents(); // Init events
  });
2. Prepare the data
Just two, minor changes are needed:

Don’t set full data set on chart init, only subset of it:
function createChart() {
  ...
  series: globalData.map(series => {
      return {
        name: series.name,
        data: series.data.slice(0, startIterator)
      }
    })
    ...
}
Calculate maxIterator so we will know when the animation should end:
function parseData(data) {
  ...
  maxIterator = Math.max.apply(null, globalData.map(series => series.data.length - 1));
}
Live update
You may have observed that in initEvents() there is a call to chartRedraw(integer) – it’s time to implement it. To get nice and smooth animation, we use series.addPoint() which adds a point to one series. Here is code:

function redrawChart(index) {
  // Set new subtitle on every redraw
  chart.setTitle(null, {
    text: Highcharts.dateFormat('%d-%m-%Y', globalData[0].data[index][0])
  }, false);

  // To each series, add a point:
  chart.series.forEach(
    (series, seriesIndex) =>
    series.addPoint(
      globalData[seriesIndex].data[index],
      false,
      false,
      false
    )
  );

  // Now, once everything is updated, redraw chart:
  chart.redraw({
    duration
  });
}
The result of the changes is presented in the following chart:



Even though the chart is animated, there are still issues to address:

Initial steps in the animation are too aggressive; it’s a good idea to set options like yAxis.softMax and xAxis.minRange to prevent this issue.
Each point can have individually set option like marker and dataLabels that means we can limit noise in the chart caused by markers using these options in addPoint() method.
The chart looks like the following after adding the changes to the code:



What’s next?
That’s not all. Our chart looks great: it’s quite easy to read which series is where, at any point, the audience can stop the animation to check the data on the chart and can easily customize it; for example, change the duration of the one-step in animation, set how many points are rendered on chart init, etc.

There’s however one more thing we can change in our dataset. Right now all series start at the same point in time and it’s easy to compare values on a chart at a specific point in time. But we cannot compare trends between countries based on the start of the outbreak in each country. In order to do that, let’s set the common origin, called Day #0, which is the first day with a confirmed case in each country.
To do that we need to:

Resign from date-time axis and use basic linear axis with labels.format.
Remove from the dataset the points that have value=0.
And voilà, here is the animated chart after the latest updates:



You can find the changes in the source code. I will not explain them here as this is basically related to the data, not the Highcharts code.

We could analyze further lines in the chart, but instead, let’s modify our data even more. Instead of showing confirmed cases in a country, we will try to display the number of confirmed cases per 1000 inhabitants indicator. All we need is an estimated population per country. We can get that from Wikipedia. Again, we start with our main chart and modify it.
In parseData() function we add the following:

Highcharts.objectEach(
  data,
  // Prepare Highcharts data-format:
  // series: [{
  //   data: [ [x, y], [x, y], ..., [x, y]]
  // }]
  (countryData, country) => globalData.push({
    name: country,
    data: countryData.map(p => [Date.parse(p.date), p.confirmed / getCountryPopulation(country) * 1000])
  })
);
Where getCountryPopulation(country) method returns population value.
To improve readability, let’s create a method which can be used in tooltip.pointFormatter and dataLabels.formatter:

function format(y) {
  return y < 0.01 ? '<0.01' : '~' + y.toFixed(2);
}
Here is the result:



The dataset provides us also with other information such as the number of deaths and recovery. Here you can find demos with these numbers demo1 and demo2.

Now you have an idea about how you can create an animated chart. Let us know what else are you able to read from the charts above? Feel free to come up with your own animated charts and share with us your experience in the comment section below.

Remember, these numbers
Bar chart race
Posted by Sebastian Wedzel | 19 comments

Post categories:
5 minutes read
Post Tags: Bar Chart Race, Journalism
 Share on Twitter, LinkedIn

Bar chart race
Have you heard of a Bar Chart Race? No? Well, it’s not a board game for data scientists, but, actually, a useful way to display time series in a bar chart format via animation.

Here is an example, and below we’ll show how to create this chart.



Creating a bar chart race with Highcharts library is easy and straightforward, thanks to the dataSorting feature. And in this tutorial, we will show you how to create a world population bar chart race.

Let’s get started!

The data used in this tutorial is the world population from 1960 to 2018. Here is the link to the data used in this demo. Now, we have the data; let’s make a function that processes the data for a particular year.

/**
 * Calculate the data output
 */
function getData(year) {

  let output = initialData.map(data => {
    return [data["Country Name"], data[year]]
  }).sort((a, b) => b[1] - a[1]);

  return ([output[0], output.slice(1, 11)]);
}
The first result is in this demo that shows the data related to the year 1960:



The next step is to add animation to the chart. To achieve this we need to add the following HTML elements: play/stop button and the <input> element with type=”range” for the interactive progress-bar. We have also to add the styling effect! (see CSS below):

@import "https://maxcdn.bootstrapcdn.com/font-awesome/4.3.0/css/font-awesome.min.css";

#parentContainer {
  min-width: 400px;
  max-width: 800px;
}

#play-controls {
  position: absolute;
  left: 100px;
  top: 350px;
}

#play-pause-button {
  width: 30px;
  height: 30px;
  cursor: pointer;
  border: 1px solid silver;
  border-radius: 3px;
  background: #f8f8f8;
}

#play-range {
  transform: translateY(2.5px);
}
We will add this the function to fit the range width after the window resize:

 events: {
   render() {
     let chart = this;

     // Responsive input
     input.style.width = chart.plotWidth - chart.legend.legendWidth + 'px'
   }
 },
The result of the previous changes are in this demo:



So far, we have a button and a range bar element, let’s create the function of the button to update the chart using the series.update feature:

/**
 * Update the chart. This happens either on updating (moving) the range input,
 * or from a timer when the timeline is playing.
 */
function update(increment) {
  if (increment) {
    input.value = parseInt(input.value) + increment;
  }
  if (input.value >= endYear) { // Auto-pause
    pause(btn);
  }

  chart.update({
    title: {
      useHTML: true,
      text: `<div>World population - overall: <b>${getData(input.value)[0][1]}<b></span></div>`
    },
  }, false, false, false)

  chart.series[0].update({
    name: input.value,
    data: getData(input.value)[1]
  })
}
And here, we link the function above to the button elements:

/**
 * Play the timeline.
 */
function play(button) {
  button.title = 'pause';
  button.className = 'fa fa-pause';
  chart.sequenceTimer = setInterval(function() {
    update(1);
  }, 500);
}

/** 
 * Pause the timeline, either when the range is ended, or when clicking the pause button.
 * Pausing stops the timer and resets the button to play mode.
 */
function pause(button) {
  button.title = 'play';
  button.className = 'fa fa-play';
  clearTimeout(chart.sequenceTimer);
  chart.sequenceTimer = undefined;
}

btn.addEventListener('click', function() {
  if (chart.sequenceTimer) {
    pause(this)
  } else {
    play(this)
  }
})

/** 
 * Trigger the update on the range bar click.
 */
input.addEventListener('click', function() {
  update()
})
Now, we have a fully worked race bar chart:



As a final step, we can attach a custom functionality to tweak the data-labels changing effect:

/**
 * Animate dataLabels functionality
 */
(function(H) {
  const FLOAT = /^-?\d+\.?\d*$/;
  // Add animated textSetter, just like fill/strokeSetters
  H.Fx.prototype.textSetter = function(proceed) {
    var startValue = this.start.replace(/ /g, ''),
      endValue = this.end.replace(/ /g, ''),
      currentValue = this.end.replace(/ /g, '');
    if ((startValue || '').match(FLOAT)) {
      startValue = parseInt(startValue, 10);
      endValue = parseInt(endValue, 10);

      // No support for float
      currentValue = Highcharts.numberFormat(
        Math.round(startValue + (endValue - startValue) * this.pos), 0);
    }
    this.elem.endText = this.end;
    this.elem.attr(
      this.prop,
      currentValue,
      null,
      true
    );
  };

  // Add textGetter, not supported at all at this moment:
  H.SVGElement.prototype.textGetter = function(hash, elem) {
    var ct = this.text.element.textContent || '';
    return this.endText ? this.endText : ct.substring(0, ct.length / 2);
  }

  // Temporary change label.attr() with label.animate():
  // In core it's simple change attr(...) => animate(...) for text prop
  H.wrap(H.Series.prototype, 'drawDataLabels', function(proceed) {
    var ret,
      attr = H.SVGElement.prototype.attr,
      chart = this.chart;

    if (chart.sequenceTimer) {
      this.points.forEach(
        point => (point.dataLabels || []).forEach(
          label => label.attr = function(hash, val) {
            if (hash && hash.text !== undefined) {
              var text = hash.text;
              delete hash.text;
              this.attr(hash);
              this.animate({
                text: text
              });
              return this;
            } else {
              return attr.apply(this, arguments);
            }
          }
        )
      );
    }
    ret = proceed.apply(this, Array.prototype.slice.call(arguments, 1));
    this.points.forEach(
      p => (p.dataLabels || []).forEach(d => d.attr = attr)
    );
    return ret;
  });
})(Highcharts);
The final result is in the demo below:



As we promised, it is easy and straightforward to create a bar chart race with Highcharts.
Animated charts with Highcharts
Posted by Mustapha Mekhatria | 2 comments

Post categories:
2 minutes read
Post Tags: Animation, Chart Animation, Plot Animation
 Share on Twitter, LinkedIn

animated charts with Highcharts
This tutorial will illustrate how to create an interactive animated chart leveraging a smart Highchart option.

Animated charts can provide a powerful and effective means to draw attention to certain aspects of the data. As an alternative to overwhelming the audience with too much data at once, animations allow the audience to gain a deeper insight into the data at a moderate speed.
 
The following chart visualizes the Arctic Sea Ice extent from 1980 to 2020:



 

The chart above displays six different lines; the (four) grey lines represent the data for 1980, 1990, 2000, and 2010; the blue line represents the most recent measurement 2020, and the red line displays the lowest record that was measured in 2012.
Without animation, the chart may overwhelm the audience, resulting in additional time and cognitive processing to comprehend the story the data is trying to present. With the inclusion of animation, the audience is enabled to digest the data in a short time effortlessly. The audience’s interest is maintained as a result of the data being displayed continuously.

The advantage of leveraging chart animations to enhance the audience experience is clear, so let’s progress to creating animated interactive charts with Highcharts.
The demo above is created using the option defer under the animation option. To enable, you simply add the deferoption for each chart required to animate. Be sure to space the line’s rendering time (1000 milliseconds) to avoid having two or more series rendered at the same time or in the wrong order:

series: [
    {
      showInLegend: false,
      animation: {
        defer: period
      }
    },
    {
      showInLegend: false,
      animation: {
        defer: period * 2
      }
    },
    ...
To get the progress time effect for each line, you can add set a value to the animation option under plotOptions:

  plotOptions: {
    series: {
      color: "#ABB2B9",
      marker: {
        enabled: false
      },
      label: {
        connectorAllowed: false
      },
      animation:{
        duration:1200
      }
    }
  },
That is it, simple and effective :).
Animations are an eloquent solution to visualize data and help the audience gain a deeper insight.
Feel free to share your experience with the animated chart using the comment sections below.
Skip to content
Demos
Support
Blog

HomeAnimationAnimation with Highcharts to Create a Lottery Wheel
Animation with Highcharts to Create a Lottery Wheel
Posted by Askel Johansson | 1 comments

Post categories:
4 minutes read
Post Tags: Animation, Lottery Wheel, SVG-based
 Share on Twitter, LinkedIn

Animation with Highcharts to create a lottery wheel
In this tutorial, we will show you how to build a lottery wheel with Highcharts. This is possible thanks to the highly customizable library capability, you can create almost any interactive SVG-based visualization such as an interactive puzzle or a snake game.
The chart below displays a lottery wheel and the four setting options:



Let’s check the code, and understand how to create such a demo.
There four main parts to the code:

Create the Chart
Rotate the animation
Select the winner
Spring the animation
Select the winner from the spring animation
Create the Chart
The first step is to create the wheel with the arrow.
The wheel code is simple and straightforward; it is just a basic pie chart:

chart = Highcharts.chart('container', {
      chart: {
        animation: false,
        marginTop: 100,
        events: {
          ...
        },
        title: {
          text: 'Chance wheel'
        },
        series: [{
          type: 'pie',
          size: '100%',
          dataLabels: {
            distance: -20
          },
          data: [
            ['Pudding', 1],
            ['Cake', 1],
            ['Salad', 1],
            ['Potato', 1],
            ['Bread', 1]
          ],
          startAngle: 360 * Math.random()
        }]
      });
The arrow is not provided out of the box using Highcharts, so you have to build it from scratch. Thanks to the renderer method, you can easily add any customized path to Highcharts code.

triangle = chart.renderer.path([
    ['M', chart.chartWidth / 2 - 10, chart.plotTop - 5],
    ['L', chart.chartWidth / 2 + 10, chart.plotTop - 5],
    ['L', chart.chartWidth / 2, chart.plotTop + 10],
    ['Z']
  ])
  .attr({
    fill: 'black'
  })
  .add();
Once this part is done, it is time to move onto the animation part.

Rotate the animation
For the rotation animation, there are two main parts:

Event handler
Chart update
The main event will come from a click on the Spin button, which will trigger the animation button.addEventListener('click', e => {....
The animation has the update chart method to render the chart according to the new processed angles. The update chart method is called in the setInterval function for each iteration, and this is what makes the rotation effect:

// Create the arrow at the top.
t = setInterval(() => { // Animation loop
      if (!physics.isActive) {
        startAngle += diff;
        if (startAngle > 360) {
          startAngle -= 360;
        }
        diff *= 0.98;
        chart.series[0].update({
          startAngle
        });
The wheel’s speed will diminish after each rotation thanks to the diff variable that is used in this clever formula diff *= 0.98;
Now, the wheel is able to rotate and stop. Let’s see how to select a winner.

Select the winner
Once the wheel ceases movement, the findWinner method below goes through the data set or slices and processes if the arrow position is within the slice start angle and the threshold winThreshold. If there is a match, the findWinner returns the slice’s index to get the label and display the winner.

const findWinner = (data) => {
  const sliceSize = 360 / data.length;
  const winThreshold = 360 - sliceSize;
  let sliceBeginning;
  for (let i in data) {
    sliceBeginning = radToDeg(data[i].shapeArgs.start) + 90;
    if (sliceBeginning > 360) {
      ...
    }
  }
  return -1;
}
So far, the demo has all the lottery wheel components (see demo below):



However, we are not done yet. Let’s have some fun and add some fabricated physics movements 🙂

Spring the animation
The most important variables to create the fabricated physics movements are force, drag, current angle, target angle, strength, and threshold. Let’s gather them all under one object physics:

let physics = {
  force: 0,
  angleVel: 0,
  angle: 0,
  prevAngle: 0, // only used to calculate winner
  strength: 0.003 + strengthSlider.value / 10000, // tweakable
  drag: 0.98 + dragSlider.value / 1000, // tweakable
  threshold: 2 + lengthSlider.value / 10, // tweakable
  targ: 0,
  isActive: false
};
Select the winner from the spring animation
The last step in this tutorial is to select the winner. As the wheel moves left and right, we read the temporary winner for each change of direction. The winner is definitely selected if the winner’s index is selected twice in a row (see code below):

if (physics.prevAngle >= physics.angle && currentWinner < 0) {
  currentWinner = findWinner(chart.series[0].data);
  foundPossibleWinner = true;
} else if (
  physics.prevAngle <= physics.angle &&
  foundPossibleWinner
) {
  const nextWinner = findWinner(chart.series[0].data);
  if (currentWinner == nextWinner) {
    chart.setTitle({
      text: 'The winner is ' +
        chart.series[0].data[currentWinner].name + '!'
    });
    foundPossibleWinner = false;
    button.disabled = false;
  } else {
    currentWinner = -1;
    foundPossibleWinner = false;
  }
}
Finally, our lottery wheel is ready to be used :)

Feel free to share your questions and comments in the comment section below. Don’t forget to let us know your experience with animation using Highcharts. Have fun with the wheel :)


Don't miss a byte
Never miss important news, tips, and tricks that will help you get the most out of your Highcharts products. We won’t spam you, sell your contact info or do anything else that would betray your trust.

By signing up you confirm to have read and accept the Privacy Policy.

Email *
Email address
1
Comments
Ben | 4 years ago

That is so cool! Can’t wait to try it

Want to leave a comment?
Comments are moderated. They will publish only if they add to the discussion in a constructive way. Please be polite.

Shortcuts
Products
Demos
Download
Get a license
Blog
Developer
Documentation
API Reference
Accessibility
Changelog
Roadmap
Highsoft Lab
Support
Highcharts Forum
Stack Overflow
Github
Support portal
How to choose the
right chart
Custom Projects
Site
Cookie Policy
Cookie Preferences
Privacy Policy
Standard License Agreement
Fair Usage Policy
Sitemap
Accessibility Statement
About
Our Story
Discover the Team
Join the Team 
Contact
Press
Code of Conduct
Due Diligence Transparency Act
© 2025 Highcharts
. All rights reserved.

