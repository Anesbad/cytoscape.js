import { expect } from 'chai';
import cytoscape from '../../src/index.mjs';
import {
  getFirstNode, getConnectedNode, getNextNode, toggleSelection, describeNode
} from '../../src/core/accessibility.mjs';

describe('accessibility', function(){

  let cy;

  const init = ( elements, options ) => {
    cy = cytoscape( Object.assign({
      headless: true,
      styleEnabled: true,
      layout: { name: 'preset' },
      elements
    }, options) );
  };

  const node = ( id, x, y, data ) => ({ data: { id, ...data }, position: { x, y } });
  const edge = ( source, target ) => ({ data: { id: source + '-' + target, source, target } });
  const id = ele => ele ? ele.id() : null;

  // c is in the centre and is connected to one node in each direction
  const cross = () => [
    node('c', 0, 0), node('l', -100, 0), node('r', 100, 0), node('u', 0, -100), node('d', 0, 100),
    edge('c', 'l'), edge('r', 'c'), edge('c', 'u'), edge('d', 'c')
  ];

  afterEach(function(){
    cy.destroy();
  });

  describe('navigation', function(){
    it('moves in each direction regardless of edge direction', function(){
      init( cross() );
      let c = cy.$id('c');

      expect( id( getNextNode( cy, c, 'ArrowLeft' ) ) ).to.equal('l');
      expect( id( getNextNode( cy, c, 'ArrowRight' ) ) ).to.equal('r');
      expect( id( getNextNode( cy, c, 'ArrowUp' ) ) ).to.equal('u');
      expect( id( getNextNode( cy, c, 'ArrowDown' ) ) ).to.equal('d');
    });

    it('stays put if there is no connected node in the direction', function(){
      init( cross() );

      expect( getConnectedNode( cy.$id('r'), 'ArrowRight' ) ).to.equal( null );
      expect( getConnectedNode( cy.$id('r'), 'ArrowUp' ) ).to.equal( null );
      expect( id( getNextNode( cy, cy.$id('r'), 'ArrowRight' ) ) ).to.equal('r');
    });

    it('ignores nodes that are not connected', function(){
      init([ node('a', 0, 0), node('near', 50, 0), node('far', 200, 20), edge('a', 'far') ]);

      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowRight' ) ) ).to.equal('far');
    });

    it('prefers the closest angle, then the closest distance', function(){
      init([
        node('a', 0, 0), node('diagonal', 50, 40), node('far', 300, 0), node('near', 200, 0),
        edge('a', 'diagonal'), edge('a', 'far'), edge('a', 'near')
      ]);

      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowRight' ) ) ).to.equal('near');
    });

    it('ignores nodes nearly perpendicular to the direction', function(){
      init([ node('a', 0, 0), node('b', 1, 100), edge('a', 'b') ]);

      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowRight' ) ) ).to.equal('a');
      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowDown' ) ) ).to.equal('b');
    });

    it('starts at the first visible node', function(){
      init([ node('a', 0, 0), node('b', 0, 0), node('c', 0, 0) ]);
      cy.$id('a').style( 'display', 'none' );

      expect( id( getFirstNode( cy ) ) ).to.equal('b');
      expect( id( getNextNode( cy, null, 'ArrowUp' ) ) ).to.equal('b');
    });

    it('handles an empty graph and a graph with only hidden nodes', function(){
      init([]);
      expect( getNextNode( cy, null, 'ArrowUp' ) ).to.equal( null );

      cy.add( node('a', 0, 0) ).style( 'visibility', 'hidden' );
      expect( getNextNode( cy, null, 'ArrowUp' ) ).to.equal( null );
    });

    it('handles a single node, a loop, and overlapping nodes', function(){
      init([ node('a', 0, 0), edge('a', 'a') ]);
      expect( id( getNextNode( cy, null, 'ArrowLeft' ) ) ).to.equal('a');
      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowLeft' ) ) ).to.equal('a');

      cy.add([ node('b', 0, 0), edge('a', 'b') ]);
      expect( id( getNextNode( cy, cy.$id('a'), 'ArrowLeft' ) ) ).to.equal('a');
    });

    it('does not move to hidden nodes or along hidden edges', function(){
      init( cross() );
      cy.$id('l').style( 'display', 'none' );
      cy.$id('r-c').style( 'visibility', 'hidden' );

      expect( id( getNextNode( cy, cy.$id('c'), 'ArrowLeft' ) ) ).to.equal('c');
      expect( id( getNextNode( cy, cy.$id('c'), 'ArrowRight' ) ) ).to.equal('c');
    });

    it('starts again if the current node was removed or hidden', function(){
      init( cross() );
      let r = cy.$id('r');
      let u = cy.$id('u');
      r.remove();
      u.style( 'display', 'none' );

      expect( id( getNextNode( cy, r, 'ArrowLeft' ) ) ).to.equal('c');
      expect( id( getNextNode( cy, u, 'ArrowDown' ) ) ).to.equal('c');
    });
  });

  describe('stepping through all nodes', function(){
    // no edges, and the positions don't match the order
    const unconnected = () => [ node('a', 300, 0), node('b', 0, 0), node('c', 100, 200) ];
    const step = ( from, key ) => id( getNextNode( cy, from && cy.$id( from ), key ) );

    it('moves to the next and previous node in order', function(){
      init( unconnected() );

      expect( step( 'a', 'PageDown' ) ).to.equal('b');
      expect( step( 'b', 'PageDown' ) ).to.equal('c');
      expect( step( 'c', 'PageUp' ) ).to.equal('b');
      expect( step( 'b', 'PageUp' ) ).to.equal('a');
    });

    it('wraps around at the ends', function(){
      init( unconnected() );

      expect( step( 'c', 'PageDown' ) ).to.equal('a');
      expect( step( 'a', 'PageUp' ) ).to.equal('c');
    });

    it('starts at the first or last visible node', function(){
      init( unconnected() );
      expect( step( null, 'PageDown' ) ).to.equal('a');
      expect( step( null, 'PageUp' ) ).to.equal('c');

      cy.$('#a, #c').style( 'display', 'none' );
      expect( step( null, 'PageDown' ) ).to.equal('b');
      expect( step( null, 'PageUp' ) ).to.equal('b');
    });

    it('skips hidden nodes, including when wrapping', function(){
      init( unconnected().concat( node('d', 0, 0) ) );
      cy.$('#b, #d').style( 'visibility', 'hidden' );

      expect( step( 'a', 'PageDown' ) ).to.equal('c');
      expect( step( 'c', 'PageDown' ) ).to.equal('a');
      expect( step( 'a', 'PageUp' ) ).to.equal('c');
    });

    it('starts again if the current node was removed or hidden', function(){
      init( unconnected() );
      let b = cy.$id('b').remove();
      expect( id( getNextNode( cy, b, 'PageDown' ) ) ).to.equal('a');

      cy.$id('c').style( 'display', 'none' );
      expect( step( 'c', 'PageUp' ) ).to.equal('a');
    });

    it('handles a single node, an empty graph, and only hidden nodes', function(){
      init([ node('a', 0, 0) ]);
      expect( step( 'a', 'PageDown' ) ).to.equal('a');
      expect( step( 'a', 'PageUp' ) ).to.equal('a');

      cy.$id('a').style( 'display', 'none' );
      expect( step( null, 'PageDown' ) ).to.equal( null );
      expect( step( null, 'PageUp' ) ).to.equal( null );

      cy.elements().remove();
      expect( step( null, 'PageDown' ) ).to.equal( null );
      expect( step( null, 'PageUp' ) ).to.equal( null );
    });
  });

  describe('selection', function(){
    it('toggles and unselects other elements for the single selection type', function(){
      init( cross() );
      cy.$('#l, #c-l').select();

      toggleSelection( cy.$id('c') );
      expect( cy.$(':selected').map( id ) ).to.deep.equal([ 'c' ]);

      toggleSelection( cy.$id('c') );
      expect( cy.$(':selected').length ).to.equal( 0 );
    });

    it('keeps other elements selected for the additive selection type', function(){
      init( cross(), { selectionType: 'additive' } );
      cy.$id('l').select();
      toggleSelection( cy.$id('c') );

      expect( cy.$(':selected').map( id ) ).to.have.members([ 'c', 'l' ]);
    });

    it('changes nothing if the node is unselectable', function(){
      init( cross() );
      cy.$id('l').select();
      cy.$id('c').unselectify();
      toggleSelection( cy.$id('c') );

      expect( cy.$(':selected').map( id ) ).to.deep.equal([ 'l' ]);
    });
  });

  describe('description', function(){
    it('uses the label style, then the label data, then the ID', function(){
      init([ node('a', 0, 0), node('b', 0, 0, { label: 'B data' }), node('c', 0, 0, { label: 'C data', name: 'C\n style' }) ]);
      cy.style().selector('#c').style( 'label', 'data(name)' ).update();

      expect( describeNode( cy.$id('a') ) ).to.equal('Node a, 0 connections');
      expect( describeNode( cy.$id('b') ) ).to.equal('Node B data, 0 connections');
      expect( describeNode( cy.$id('c') ) ).to.equal('Node C style, 0 connections');
    });

    it('does not repeat the word node', function(){
      init([ node('a', 0, 0, { label: 'Node A' }) ]);

      expect( describeNode( cy.$id('a') ) ).to.equal('Node A, 0 connections');
    });

    it('includes the visible connections and the selected state', function(){
      init( cross() );
      cy.$id('l').select();
      expect( describeNode( cy.$id('l') ) ).to.equal('Node l, 1 connection, selected');
      expect( describeNode( cy.$id('c') ) ).to.equal('Node c, 4 connections');

      cy.$id('l').style( 'display', 'none' );
      expect( describeNode( cy.$id('c') ) ).to.equal('Node c, 3 connections');
    });

    it('works without style enabled', function(){
      init( cross(), { styleEnabled: false } );

      expect( describeNode( cy.$id('c') ) ).to.equal('Node c, 4 connections');
      expect( id( getNextNode( cy, cy.$id('c'), 'ArrowLeft' ) ) ).to.equal('l');
    });
  });

  it('allows the option on a headless instance', function(){
    init( cross(), { accessibility: true } );

    expect( cy.nodes().length ).to.equal( 5 );
    expect( cy._private.removeAccessibility ).to.not.exist;
    expect( () => cy.destroy() ).to.not.throw();
  });

});
