
/* global $, cy,  */

(function(){
  var idCounter = 0;

  function makeId(){
    return 'ele' + ( ++idCounter );
  }

  // Validate node and edge quantities
  function number(group){
    var input = $('#' + group + '-number');
    var raw = input.value.trim();

    if( raw === '' ){
      return 0;
    }

    var val = Number(raw);

    if( !/^\d+$/.test(raw) || !Number.isSafeInteger(val) ){
      throw new Error(
        'Please enter a non-negative whole number for ' + group + '.'
      );
    }

    return val;
  }

  // Display error messages on the webpage
  function showError(message){
    $('#add-remove-error').textContent = message;
  }

  function time(callback){
    var start = new Date();
    callback();
    var end = new Date();

    $('#add-remove-time').innerHTML = ( (end - start) + ' ms' );
  }

  $('#add-elements-button').addEventListener('click', function(){

    // Clear previous error message
    showError('');

    var n;
    var e;

    // Validate both inputs before adding elements
    try {
      n = number('nodes');
      e = number('edges');
    } catch(error){
      showError(error.message);
      return;
    }

    // Prevent empty operations
    if( n === 0 && e === 0 ){
      showError('Please enter a quantity to add.');
      return;
    }

    // Prevent edge creation when no nodes are available
    if( n === 0 && e > 0 && cy.nodes().length === 0 ){
      showError('Please add nodes before adding edges.');
      return;
    }

    var width = cy.width();
    var height = cy.height();

    var nodes = [];

    for(var i = 0; i < n; i++){
      nodes.push({
        group: 'nodes',
        data: {
          id: makeId(),
          weight: Math.round( Math.random() * 100 )
        },
        position: {
          x: Math.random() * width,
          y: Math.random() * height
        }
      });
    }

    // Use existing nodes if no new nodes are added
    var pool = nodes.length > 0 ? nodes : cy.nodes().jsons();

    function randNodeId(){
      return pool[ Math.floor(Math.random() * pool.length) ].data.id;
    }

    var edges = [];

    for(var i = 0; i < e; i++){
      edges.push({
        group: 'edges',
        data: {
          id: makeId(),
          weight: Math.round( Math.random() * 100 ),
          source: randNodeId(),
          target: randNodeId()
        }
      });
    }

    var eles = {
      nodes: nodes,
      edges: edges
    };

    time(function(){
      cy.add( eles );
    });
  });

  $('#remove-selected-button').addEventListener('click', function(){
    showError('');

    var eles = cy.elements(':selected');

    time(function(){
      eles.remove();
    });
  });
})();
