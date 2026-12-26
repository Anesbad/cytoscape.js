/*
Keyboard navigation, current node highlight, and screen reader announcements.
This is all opt-in via the `accessibility: true` init option.

The highlight is a DOM element placed over the graph rather than a style bypass,
so the user's own styles, cy.json(), and exported images are never affected.
*/

const DIRECTIONS = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }
};

// keys that step through all of the visible nodes in the graph's order, connected or not
const STEPS = {
  PageDown: 1,
  PageUp: -1
};

const MAX_ANGLE = Math.PI / 3; // a node further than this from the arrow's direction isn't a match
const ANGLE_TOLERANCE = 1e-6; // angles closer than this are a tie, so the nearest node is used

const DEFAULT_ATTRIBUTES = {
  'tabindex': '0',
  'role': 'application', // so that screen readers pass the arrow keys on to the graph
  'aria-label': 'Interactive graph. Use the arrow keys to move between connected nodes, Page Down and Page Up to move through all nodes, Enter to select, and Escape to clear the highlight.'
};

const HIGHLIGHT_WIDTH = 4;
const HIGHLIGHT_OFFSET = 2; // how far the border extends past the node; small so that it doesn't cover the label
const HIGHLIGHT_MIN_SIZE = 20; // so that it can be seen when zoomed out
const PAN_MARGIN = 20;

// black with a white line on each side, so it stands out on any background
const HIGHLIGHT_STYLE = {
  'position': 'absolute',
  'z-index': '10', // above the canvas layers
  'box-sizing': 'border-box',
  'border': `${HIGHLIGHT_WIDTH}px solid #000`,
  'box-shadow': '0 0 0 1px #fff, inset 0 0 0 2px #fff',
  'pointer-events': 'none',
  'display': 'none'
};

// hidden visually but still available to screen readers
const LIVE_REGION_STYLE = {
  'position': 'absolute',
  'top': '0',
  'left': '0',
  'width': '1px',
  'height': '1px',
  'margin': '0',
  'padding': '0',
  'border': '0',
  'overflow': 'hidden',
  'clip-path': 'inset(50%)',
  'white-space': 'nowrap',
  'pointer-events': 'none'
};

const isUsable = node => node != null && !node.removed() && node.visible();

const visibleEdges = node => node.connectedEdges().filter( edge => edge.visible() );

export const getFirstNode = function( cy ){
  return getAdjacentNode( cy, null, 'PageDown' );
};

// get the next or previous visible node in the graph's order, wrapping around at the ends;
// without a usable current node, start from the first or last node respectively
export const getAdjacentNode = function( cy, current, key ){
  let nodes = cy.nodes().filter( isUsable );
  let step = STEPS[ key ];
  let index = isUsable( current ) ? nodes.indexOf( current ) + step : ( step > 0 ? 0 : -1 );

  return nodes[ ( index + nodes.length ) % nodes.length ] || null;
};

// get the connected node that is closest in angle to the arrow key's direction, or null if there is none
export const getConnectedNode = function( node, key ){
  let dir = DIRECTIONS[ key ];
  let pos = node.position();
  let edges = visibleEdges( node );
  let best = null;
  let bestAngle = Infinity;
  let bestDistance = Infinity;

  for( let i = 0; i < edges.length; i++ ){
    let source = edges[i].source();
    let other = source.same( node ) ? edges[i].target() : source;

    if( other.same( node ) || !isUsable( other ) ){ continue; }

    let otherPos = other.position();
    let dx = otherPos.x - pos.x;
    let dy = otherPos.y - pos.y;
    let distance = Math.sqrt( dx * dx + dy * dy );

    if( !( distance > 0 ) ){ continue; } // no direction if on the same spot

    let along = dx * dir.x + dy * dir.y;
    let across = Math.abs( dx * dir.y - dy * dir.x );
    let angle = Math.atan2( across, along );

    if( angle > MAX_ANGLE + ANGLE_TOLERANCE ){ continue; }

    let isTie = Math.abs( angle - bestAngle ) <= ANGLE_TOLERANCE;

    if( isTie ? distance < bestDistance : angle < bestAngle ){
      best = other;
      bestAngle = angle;
      bestDistance = distance;
    }
  }

  return best;
};

// get the node that should be current after a navigation key is pressed; null only if there's no visible node
export const getNextNode = function( cy, current, key ){
  if( STEPS[ key ] ){ return getAdjacentNode( cy, current, key ); }

  if( !isUsable( current ) ){ return getFirstNode( cy ); }

  return getConnectedNode( current, key ) || current;
};

export const toggleSelection = function( node ){
  let cy = node.cy();

  if( node.selected() ){
    node.unselect();
  } else {
    node.select();

    // same as for a tap
    if( node.selected() && cy.selectionType() === 'single' ){
      cy.elements().filter( ele => ele.selected() && !ele.same( node ) ).unselect();
    }
  }
};

export const describeNode = function( node ){
  let styleLabel = node.cy().styleEnabled() ? node.pstyle( 'label' ).strValue : null;
  let dataLabel = node.data( 'label' );
  let clean = label => label == null ? '' : ( '' + label ).replace( /\s+/g, ' ' ).trim();
  let name = clean( styleLabel ) || clean( dataLabel ) || node.id();
  let count = visibleEdges( node ).length;

  return [
    /^node\b/i.test( name ) ? name : `Node ${name}`, // avoid "Node Node A"
    `${count} connection${count === 1 ? '' : 's'}`
  ].concat( node.selected() ? 'selected' : [] ).join( ', ' );
};

const createElement = function( parent, name, style ){
  let domEle = parent.ownerDocument.createElement( 'div' );

  domEle.setAttribute( 'data-id', name );
  Object.keys( style ).forEach( prop => domEle.style.setProperty( prop, style[ prop ] ) );
  parent.appendChild( domEle );

  return domEle;
};

const panIntoView = function( cy, node ){
  let bb = node.renderedBoundingBox({ includeLabels: false, includeOverlays: false });

  // how much to pan on one axis
  let getDelta = ( start, end, size ) => {
    if( !( size > 0 ) || ( start >= 0 && end <= size ) ){ return 0; }
    if( end - start + 2 * PAN_MARGIN > size ){ return ( size - start - end ) / 2; } // centre if it can't fit
    return start < 0 ? PAN_MARGIN - start : size - PAN_MARGIN - end;
  };

  let x = getDelta( bb.x1, bb.x2, cy.width() );
  let y = getDelta( bb.y1, bb.y2, cy.height() );

  if( x !== 0 || y !== 0 ){ cy.panBy({ x, y }); }
};

let corefn = ({

  // called whenever a renderer is created, i.e. on init, mount, and unmount
  initAccessibility: function(){
    let cy = this;
    let _p = cy._private;
    let container = cy.container();

    if( !_p.options.accessibility || !container || cy.headless() ){ return; }

    let rendererData = cy.renderer().data;
    let parent = ( rendererData && rendererData.canvasContainer ) || container;
    let highlight = createElement( parent, 'accessibility-highlight', HIGHLIGHT_STYLE );
    let liveRegion = createElement( parent, 'accessibility-live-region', LIVE_REGION_STYLE );
    let addedAttributes = [];
    let current = null;

    liveRegion.setAttribute( 'aria-live', 'polite' );
    liveRegion.setAttribute( 'aria-atomic', 'true' );
    highlight.setAttribute( 'aria-hidden', 'true' );

    Object.keys( DEFAULT_ATTRIBUTES ).forEach( name => {
      let isNamed = name === 'aria-label' && container.hasAttribute( 'aria-labelledby' );

      if( !container.hasAttribute( name ) && !isNamed ){
        container.setAttribute( name, DEFAULT_ATTRIBUTES[ name ] );
        addedAttributes.push( name );
      }
    } );

    let announce = function( text ){
      // identical text isn't read out again, so make it differ invisibly
      liveRegion.textContent = text && text === liveRegion.textContent ? text + '\u00a0' : text;
    };

    let updateHighlight = function(){
      if( !current ){
        highlight.style.display = 'none';
        return;
      }

      let bb = current.renderedBoundingBox({ includeLabels: false, includeOverlays: false });
      let w = Math.max( bb.w + 2 * HIGHLIGHT_OFFSET, HIGHLIGHT_MIN_SIZE );
      let h = Math.max( bb.h + 2 * HIGHLIGHT_OFFSET, HIGHLIGHT_MIN_SIZE );

      highlight.style.left = `${( bb.x1 + bb.x2 - w ) / 2}px`;
      highlight.style.top = `${( bb.y1 + bb.y2 - h ) / 2}px`;
      highlight.style.width = `${w}px`;
      highlight.style.height = `${h}px`;
      highlight.style.borderRadius = current.pstyle( 'shape' ).value === 'ellipse' ? '50%' : '6px';
      highlight.style.display = 'block';
    };

    let setCurrent = function( node, text ){
      current = node;
      updateHighlight();
      announce( text );
    };

    let loseCurrent = () => setCurrent( null, 'The current node is no longer available' );

    let onKeyDown = function( e ){
      let hasModifier = e.altKey || e.ctrlKey || e.metaKey || e.shiftKey;

      // leave browser shortcuts and any focusable content inside of the container alone
      if( e.target !== container || e.defaultPrevented || hasModifier ){ return; }

      if( DIRECTIONS[ e.key ] || STEPS[ e.key ] ){
        e.preventDefault(); // don't scroll the page

        let next = getNextNode( cy, current, e.key );

        if( !next ){
          setCurrent( null, 'The graph has no visible nodes' );
        } else if( !current || !next.same( current ) ){
          panIntoView( cy, next );
          setCurrent( next, describeNode( next ) );
        }
      } else if( e.key === 'Enter' && current ){
        e.preventDefault();

        if( e.repeat ){ return; } // don't toggle continuously while the key is held

        if( !isUsable( current ) ){
          loseCurrent();
          return;
        }

        let wasSelected = current.selected();

        toggleSelection( current );

        // n.b. a listener on the selection may have removed the node
        if( current && current.selected() !== wasSelected ){
          announce( describeNode( current ) + ( wasSelected ? ', not selected' : '' ) );
        }
      } else if( e.key === 'Escape' && current ){
        e.preventDefault();
        setCurrent( null, '' );
      }
    };

    let onRemove = function( e ){
      if( current && e.target.same( current ) ){ loseCurrent(); }
    };

    // follow the node as the viewport, positions, and styles change
    let onRender = function(){
      if( current && !isUsable( current ) ){
        loseCurrent();
      } else if( current ){
        updateHighlight();
      }
    };

    container.addEventListener( 'keydown', onKeyDown );
    cy.on( 'remove', onRemove );
    cy.on( 'render', onRender );

    _p.removeAccessibility = function(){
      container.removeEventListener( 'keydown', onKeyDown );
      cy.off( 'remove', onRemove );
      cy.off( 'render', onRender );

      [ highlight, liveRegion ].forEach( domEle => {
        if( domEle.parentNode ){ domEle.parentNode.removeChild( domEle ); }
      } );

      addedAttributes.forEach( name => {
        // keep the attribute if the user has since set their own value
        if( container.getAttribute( name ) === DEFAULT_ATTRIBUTES[ name ] ){
          container.removeAttribute( name );
        }
      } );

      current = null;
    };
  },

  // called whenever a renderer is destroyed, i.e. on destroy, mount, and unmount
  destroyAccessibility: function(){
    let _p = this._private;

    if( _p.removeAccessibility ){
      _p.removeAccessibility();
      _p.removeAccessibility = null;
    }
  }

});

export default corefn;
