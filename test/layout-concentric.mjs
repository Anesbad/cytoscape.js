
import { expect } from 'chai';
import cytoscape from '../src/test.mjs';

describe('Layout concentric', function(){

  function getNodeDistances( reverseOrder ){
    var cy = cytoscape({
      headless: true,
      elements: [
        { data: { id: 'a', weight: 10 } },
        { data: { id: 'b', weight: 5 } }
      ]
    });

    var layout = cy.layout({
      name: 'concentric',
      animate: false,
      fit: false,
      reverseOrder: reverseOrder,
      boundingBox: { x1: 0, y1: 0, w: 500, h: 500 },
      concentric: function( node ){
        return node.data('weight');
      },
      levelWidth: function(){
        return 1;
      }
    });

    layout.run();

    var center = { x: 250, y: 250 };
    var posA = cy.$('#a').position();
    var posB = cy.$('#b').position();

    var distanceA = Math.sqrt(
      Math.pow(posA.x - center.x, 2) +
      Math.pow(posA.y - center.y, 2)
    );

    var distanceB = Math.sqrt(
      Math.pow(posB.x - center.x, 2) +
      Math.pow(posB.y - center.y, 2)
    );

    cy.destroy();

    return { distanceA: distanceA, distanceB: distanceB };
  }

  it('uses descending node values by default', function(){
    var distances = getNodeDistances( false );

    expect( distances.distanceA ).to.be.lessThan( distances.distanceB );
  });

  it('reverses node value ordering when reverseOrder is enabled', function(){
    var distances = getNodeDistances( true );

    expect( distances.distanceA ).to.be.greaterThan( distances.distanceB );
  });

  it('reverses ordering across multiple concentric levels', function(){
    var cy = cytoscape({
      headless: true,
      elements: [
        { data: { id: 'a', weight: 10 } },
        { data: { id: 'b', weight: 5 } },
        { data: { id: 'c', weight: 1 } }
      ]
    });

    var layout = cy.layout({
      name: 'concentric',
      animate: false,
      fit: false,
      reverseOrder: true,
      boundingBox: { x1: 0, y1: 0, w: 500, h: 500 },
      concentric: function( node ){
        return node.data('weight');
      },
      levelWidth: function(){
        return 1;
      }
    });

    layout.run();

    var center = { x: 250, y: 250 };

    function distance( id ){
      var pos = cy.$('#' + id).position();

      return Math.sqrt(
        Math.pow(pos.x - center.x, 2) +
        Math.pow(pos.y - center.y, 2)
      );
    }

    expect( distance('c') ).to.be.lessThan( distance('b') );
    expect( distance('b') ).to.be.lessThan( distance('a') );

    cy.destroy();
  });

});
