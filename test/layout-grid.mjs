
import { expect } from 'chai';
import cytoscape from '../src/index.mjs';

describe('Grid layout validation', function(){
  it('should produce finite positions with zero rows', function(){
    let cy = cytoscape({
      headless: true,
      elements: [
        { data: { id: 'a' } },
        { data: { id: 'b' } }
      ]
    });

    try {
      cy.layout({
        name: 'grid',
        rows: 0,
        boundingBox: { x1: 0, y1: 0, w: 200, h: 200 }
      }).run();

      cy.nodes().forEach(node => {
        expect(Number.isFinite(node.position('x'))).to.equal(true);
        expect(Number.isFinite(node.position('y'))).to.equal(true);
      });
    } finally {
      cy.destroy();
    }
  });

  it('should produce finite positions with zero columns', function(){
    let cy = cytoscape({
      headless: true,
      elements: [
        { data: { id: 'a' } },
        { data: { id: 'b' } }
      ]
    });

    try {
      cy.layout({
        name: 'grid',
        cols: 0,
        boundingBox: { x1: 0, y1: 0, w: 200, h: 200 }
      }).run();

      cy.nodes().forEach(node => {
        expect(Number.isFinite(node.position('x'))).to.equal(true);
        expect(Number.isFinite(node.position('y'))).to.equal(true);
      });
    } finally {
      cy.destroy();
    }
  });
});

describe('Grid layout error recovery', function(){
  it('should preserve node positions when a layout transform fails', function(){
    let cy = cytoscape({
      headless: true,
      elements: [
        { data: { id: 'a' }, position: { x: 10, y: 10 } },
        { data: { id: 'b' }, position: { x: 20, y: 20 } },
        { data: { id: 'c' }, position: { x: 30, y: 30 } }
      ],
      layout: { name: 'preset' }
    });

    try {
      let before = cy.nodes().map(node => ({
        x: node.position('x'),
        y: node.position('y')
      }));

      expect(() => {
        cy.layout({
          name: 'grid',
          animate: false,
          fit: false,
          boundingBox: { x1: 0, y1: 0, w: 300, h: 300 },
          transform: (node, pos) => {
            if( node.id() === 'b' ){
              throw new Error('Simulated layout failure');
            }

            return pos;
          }
        }).run();
      }).to.throw('Simulated layout failure');

      let after = cy.nodes().map(node => ({
        x: node.position('x'),
        y: node.position('y')
      }));

      expect(after).to.deep.equal(before);

      // Verify that a subsequent valid layout still works.
      expect(() => {
        cy.layout({
          name: 'grid',
          animate: false,
          fit: false,
          boundingBox: { x1: 0, y1: 0, w: 300, h: 300 }
        }).run();
      }).not.to.throw();

      let recovered = cy.nodes().map(node => ({
        x: node.position('x'),
        y: node.position('y')
      }));

      expect(recovered).not.to.deep.equal(before);

      cy.nodes().forEach(node => {
        expect(Number.isFinite(node.position('x'))).to.equal(true);
        expect(Number.isFinite(node.position('y'))).to.equal(true);
      });
    } finally {
      cy.destroy();
    }
  });
});
