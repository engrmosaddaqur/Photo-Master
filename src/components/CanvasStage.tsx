              {/* Interactive On-Canvas Shape / Path Vertex Editing Overlay */}
              {(() => {
                const activeShapeForVertex =
                  (editingShapeLayerId
                    ? activeDoc.layers.find((l) => l.id === editingShapeLayerId && l.type === 'shape')
                    : null) ??
                  ((activeTool === 'direct-select' ||
                    activeTool === 'add-anchor' ||
                    activeTool === 'delete-anchor' ||
                    activeTool === 'convert-point')
                    ? activeDoc.layers.find(
                        (l) => l.id === activeDoc.selectedLayerId && l.type === 'shape'
                      )
                    : null);
                if (!activeShapeForVertex) return null;
                const vertices =
                  activeShapeForVertex.shapeVertices && activeShapeForVertex.shapeVertices.length >= 2
                    ? activeShapeForVertex.shapeVertices
                    : convertShapeLayerToVertices(activeShapeForVertex);
                const closed =
                  activeShapeForVertex.shapeClosed ?? activeShapeForVertex.shapeKind !== 'line';
                return (
                  <VertexPathEditor
                    vertices={vertices}
                    closed={closed}
                    docWidth={activeDoc.width}
                    docHeight={activeDoc.height}
                    activeTool={activeTool}
                    selectedVertexIndex={selectedVertexIndex}
                    onSelectVertex={setSelectedVertexIndex}
                    onChangeVertices={(nextVerts, commit) =>
                      updateShapeVertices(activeShapeForVertex.id, nextVerts, commit, closed)
                    }
                    onResetShape={() => {
                      updateLayerProps(
                        activeShapeForVertex.id,
                        { shapeVertices: undefined },
                        true
                      );
                      setSelectedVertexIndex(null);
                    }}
                    onDone={() => {
                      setEditingShapeLayerId(null);
                      setSelectedVertexIndex(null);
                    }}
                    label={`Vertices: ${activeShapeForVertex.name}`}
                  />
                );
              })()}