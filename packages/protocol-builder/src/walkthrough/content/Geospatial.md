<!--
  Walkthrough for the "Geospatial" stage. See Sociogram.md for how this
  file becomes a walkthrough: "## " headings are steps, and HTML-comment
  directives (section:, field:, control:, scene:, include:) say where a
  step points.
-->

# Geospatial

## What a geospatial stage is

<!-- scene: geospatial-intro -->

The Geospatial stage is a name interpreter: it collects information about alters already named, and doesn't create new ones. It shows a map and renders a GeoJSON shape file, where each shape can be selected. When selected, the value of that shape is assigned to the alter. Clicking the Next button moves on to the next alter.

The map is drawn by Mapbox, a map service, so the stage needs an internet connection during the interview, and an API key.

Read the full [Geospatial documentation](https://documentation.networkcanvas.com/design-protocols/interface-documentation/geospatial).

## When to use it

Use this stage when a visual map will help participants to locate a place, or when you want to collect location data at your own resolution (such as census tracts, districts, or countries).

> Avoid: Using this stage if your study needs to run fully offline. Because it loads maps from Mapbox, it requires an internet connection during the interview.

<!-- include: node-type -->

<!-- include: filter-network -->

## Add a Mapbox API key

<!-- section: map-access -->
<!-- field: mapOptions.tokenAssetId -->

The map can only be drawn with an API key from your own [Mapbox](https://www.mapbox.com/) account. Mapbox offers a free tier that suits small projects.

A protocol started from a template that has a map uses Network Canvas's shared testing key, which is rate-limited and for evaluation only. Replace it with your own key before you collect data.

Read how to [get a Mapbox key](https://documentation.networkcanvas.com/design-protocols/interface-documentation/geospatial#mapbox-configuration).

## Choose the selectable areas

<!-- section: map-layers -->
<!-- field: mapOptions.dataSourceAssetId -->

The **Layer data source** is a [GeoJSON](https://geojson.org/) file that outlines the areas the participant can select, such as census tracts, ZIP codes or neighborhoods. Each area in the file carries properties, such as its ID or name.

> Avoid: Excessively large GeoJSON files that contain areas far outside the intended selection areas. This can lead to slower performance when loading the map.

## Choose what a selection records

<!-- section: map-layers -->
<!-- field: mapOptions.targetFeatureProperty -->
<!-- scene: geospatial-property -->

The **Map selection property** is the property whose value is saved when the participant selects an area. The properties offered are the ones in the chosen layer, so choose the layer first. If you change the layer later, you can't save the stage until you choose a property that the new layer has.

> Do: Choose a unique property, such as `zipcode` or `census_tract`, so each area is clearly distinguishable.

## Write the prompts

<!-- section: prompts -->

Each prompt explains to the participant which location should be selected for the given alter. The participant answers each prompt for every alter.

Read more about [prompts](https://documentation.networkcanvas.com/design-protocols/key-concepts/prompts).

## Choose the map style

<!-- section: map-appearance -->
<!-- field: mapOptions.style -->

The **Mapbox style** controls how the map looks. Looks include streets, outdoors, satellite imagery, or a light or dark map. Pick a style appropriate to the task. Different styles may display different map features.

## Choose the outline color

<!-- section: map-appearance -->
<!-- field: mapOptions.color -->

This color outlines every selectable area, and fills the area the participant has selected. Use a color that stands out against the map style.

## Show public transit

<!-- section: map-appearance -->
<!-- field: mapOptions.showTransit -->

**Show public transit** draws rail lines and stations on the map, with their names, which can help participants orient themselves when selecting areas.

## Let participants search

<!-- section: map-appearance -->
<!-- field: mapOptions.allowSearch -->

**Allow location search** adds a search box at the top left of the map, for addresses, neighborhoods and points of interest. Choosing a result moves the map there, and the participant can then select the area. Search uses the Mapbox Search API, which may add to your Mapbox costs.

## Set where the map opens

<!-- section: map-view -->
<!-- field: mapOptions.center -->

Type the longitude and latitude the map is centered on and its **Starting zoom**, or click **Set the starting view on a map** to find the view by moving a map. The recenter button on the participant's map returns to this view.

> Do: Make sure the selectable areas from your GeoJSON file are visible within the initial map view.

<!-- include: built-in-wording -->

<!-- include: skip-logic -->

<!-- include: interviewer-guidance -->

<!-- include: preview -->
