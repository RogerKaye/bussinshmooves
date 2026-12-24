import {
  BOARD_LEFT,
  BOARD_TOP,
  BUBBLE_DIAMETER,
  BUBBLE_RADIUS,
  BubbleColorId,
  EVEN_ROW_COLS,
  MAX_GRID_ROWS,
  ODD_ROW_COLS,
  ROW_HEIGHT,
} from './constants';

export interface GridCell {
  row: number;
  col: number;
}

export interface GridBubble {
  row: number;
  col: number;
  color: BubbleColorId;
}

export function getColsForRow(row: number): number {
  return row % 2 === 0 ? EVEN_ROW_COLS : ODD_ROW_COLS;
}

export function isValidCell(row: number, col: number): boolean {
  if (row < 0 || row >= MAX_GRID_ROWS) return false;
  return col >= 0 && col < getColsForRow(row);
}

export function gridToPixel(
  row: number,
  col: number,
  ceilingOffsetRows: number
): { x: number; y: number } {
  const isOdd = row % 2 === 1;
  const x = BOARD_LEFT + BUBBLE_RADIUS + col * BUBBLE_DIAMETER + (isOdd ? BUBBLE_RADIUS : 0);
  const y = BOARD_TOP + (ceilingOffsetRows + row) * ROW_HEIGHT + BUBBLE_RADIUS;
  return { x, y };
}

export function getNeighbors(row: number, col: number): GridCell[] {
  const isOdd = row % 2 === 1;
  const offsets: Array<[number, number]> = isOdd
    ? [
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [-1, -1],
        [-1, 0],
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 0],
      ];

  const result: GridCell[] = [];
  for (const [dr, dc] of offsets) {
    const nr = row + dr;
    const nc = col + dc;
    if (isValidCell(nr, nc)) {
      result.push({ row: nr, col: nc });
    }
  }
  return result;
}

export class HexGrid<T extends { color: BubbleColorId }> {
  private cells: Map<string, T> = new Map();

  private static key(row: number, col: number): string {
    return `${row},${col}`;
  }

  clear(): void {
    this.cells.clear();
  }

  get(row: number, col: number): T | undefined {
    return this.cells.get(HexGrid.key(row, col));
  }

  has(row: number, col: number): boolean {
    return this.cells.has(HexGrid.key(row, col));
  }

  set(row: number, col: number, value: T): void {
    this.cells.set(HexGrid.key(row, col), value);
  }

  delete(row: number, col: number): boolean {
    return this.cells.delete(HexGrid.key(row, col));
  }

  entries(): Array<{ row: number; col: number; item: T }> {
    const list: Array<{ row: number; col: number; item: T }> = [];
    for (const [key, item] of this.cells.entries()) {
      const [rStr, cStr] = key.split(',');
      list.push({ row: Number(rStr), col: Number(cStr), item });
    }
    return list;
  }

  size(): number {
    return this.cells.size;
  }

  getPresentColors(): BubbleColorId[] {
    const colors = new Set<BubbleColorId>();
    for (const item of this.cells.values()) {
      colors.add(item.color);
    }
    return Array.from(colors);
  }

  /**
   * Finds the closest unoccupied valid cell to a pixel coordinate (x, y).
   */
  findNearestEmptyCell(x: number, y: number, ceilingOffsetRows: number): GridCell | null {
    const approxRow = Math.max(
      0,
      Math.min(
        MAX_GRID_ROWS - 1,
        Math.round((y - BOARD_TOP - BUBBLE_RADIUS) / ROW_HEIGHT - ceilingOffsetRows)
      )
    );

    let best: GridCell | null = null;
    let bestDistSq = Infinity;

    const minRow = Math.max(0, approxRow - 2);
    const maxRow = Math.min(MAX_GRID_ROWS - 1, approxRow + 2);

    for (let r = minRow; r <= maxRow; r++) {
      const cols = getColsForRow(r);
      for (let c = 0; c < cols; c++) {
        if (this.has(r, c)) continue;
        const pos = gridToPixel(r, c, ceilingOffsetRows);
        const dx = pos.x - x;
        const dy = pos.y - y;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          best = { row: r, col: c };
        }
      }
    }

    return best;
  }

  /**
   * BFS to find all connected bubbles matching the color at (startRow, startCol).
   */
  findColorCluster(startRow: number, startCol: number): GridCell[] {
    const startItem = this.get(startRow, startCol);
    if (!startItem) return [];

    const targetColor = startItem.color;
    const visited = new Set<string>();
    const queue: GridCell[] = [{ row: startRow, col: startCol }];
    const cluster: GridCell[] = [];

    visited.add(HexGrid.key(startRow, startCol));

    while (queue.length > 0) {
      const curr = queue.shift()!;
      cluster.push(curr);

      for (const n of getNeighbors(curr.row, curr.col)) {
        const k = HexGrid.key(n.row, n.col);
        if (visited.has(k)) continue;
        const neighborItem = this.get(n.row, n.col);
        if (neighborItem && neighborItem.color === targetColor) {
          visited.add(k);
          queue.push(n);
        }
      }
    }

    return cluster;
  }

  /**
   * BFS from row 0 (ceiling) to find all bubbles that are NOT anchored to the top.
   */
  findFloatingBubbles(): GridCell[] {
    const anchored = new Set<string>();
    const queue: GridCell[] = [];

    const topCols = getColsForRow(0);
    for (let c = 0; c < topCols; c++) {
      if (this.has(0, c)) {
        const k = HexGrid.key(0, c);
        anchored.add(k);
        queue.push({ row: 0, col: c });
      }
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const n of getNeighbors(curr.row, curr.col)) {
        const k = HexGrid.key(n.row, n.col);
        if (anchored.has(k) || !this.has(n.row, n.col)) continue;
        anchored.add(k);
        queue.push(n);
      }
    }

    const floating: GridCell[] = [];
    for (const { row, col } of this.entries()) {
      if (!anchored.has(HexGrid.key(row, col))) {
        floating.push({ row, col });
      }
    }

    return floating;
  }
}
