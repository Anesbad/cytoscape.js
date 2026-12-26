/* global cytoscape, document, window, MutationObserver */

(function(){
  var createGraph = function( id, accessibility ){
    return cytoscape({
      container: document.getElementById( id ),
      accessibility: accessibility,
      layout: { name: 'preset', fit: true, padding: 50 },
      style: [
        { selector: 'node', style: { 'label': 'data(label)', 'background-color': '#0b57d0' } },
        { selector: 'node:selected', style: { 'background-color': '#b3261e' } },
        { selector: '#server', style: { 'shape': 'round-rectangle', 'width': 60 } }
      ],
      elements: [
        { data: { id: 'router', label: 'Router' }, position: { x: 200, y: 150 } },
        { data: { id: 'laptop', label: 'Laptop' }, position: { x: 50, y: 150 } },
        { data: { id: 'server', label: 'Server' }, position: { x: 350, y: 150 } },
        { data: { id: 'phone', label: 'Phone' }, position: { x: 200, y: 30 } },
        { data: { id: 'printer', label: 'Printer' }, position: { x: 200, y: 270 } },
        { data: { id: 'backup' }, position: { x: 350, y: 270 } }, // no label, so its ID is announced
        { data: { id: 'tablet', label: 'Tablet (offline)' }, position: { x: 50, y: 270 } }, // not connected
        { data: { source: 'router', target: 'laptop' } },
        { data: { source: 'router', target: 'server' } },
        { data: { source: 'router', target: 'phone' } },
        { data: { source: 'router', target: 'printer' } },
        { data: { source: 'server', target: 'backup' } }
      ]
    });
  };

  window.cyOff = createGraph( 'cy-off', false );
  window.cy = createGraph( 'cy-on', true );

  // show the announcements on the page so that the demo can be followed without a screen reader
  var liveRegion = document.querySelector( '#cy-on [aria-live]' );

  new MutationObserver( function(){
    document.getElementById( 'announcement' ).textContent = liveRegion.textContent;
  } ).observe( liveRegion, { childList: true } );
})();
