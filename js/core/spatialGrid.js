/**
 * Равномерная пространственная сетка.
 *
 * Нужна, чтобы «кто рядом» не превращалось в перебор всех организмов.
 * На 300 телах разница ещё незаметна, на 3000 — решающая: ИИ будет
 * опрашивать соседей каждый тик у каждого организма.
 */
export class SpatialGrid {
  constructor(cellSize = 128) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.items = [];
  }

  _key(cx, cy) {
    return cx + ',' + cy;
  }

  clear() {
    this.cells.clear();
    this.items.length = 0;
  }

  insert(entity) {
    const size = this.cellSize;
    const cx = Math.floor(entity.x / size);
    const cy = Math.floor(entity.y / size);
    const key = this._key(cx, cy);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push(entity);
    this.items.push(entity);
  }

  rebuild(entities) {
    this.clear();
    for (let i = 0; i < entities.length; i++) this.insert(entities[i]);
  }

  /** Все объекты в радиусе; обратный вызов получает (объект, расстояние). */
  queryCircle(x, y, radius, cb) {
    const size = this.cellSize;
    const minX = Math.floor((x - radius) / size);
    const maxX = Math.floor((x + radius) / size);
    const minY = Math.floor((y - radius) / size);
    const maxY = Math.floor((y + radius) / size);
    const r2 = radius * radius;

    for (let cx = minX; cx <= maxX; cx++) {
      for (let cy = minY; cy <= maxY; cy++) {
        const bucket = this.cells.get(this._key(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const e = bucket[i];
          const dx = e.x - x;
          const dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 <= r2) cb(e, Math.sqrt(d2));
        }
      }
    }
  }

  countNear(x, y, radius) {
    let n = 0;
    this.queryCircle(x, y, radius, () => {
      n++;
    });
    return n;
  }
}
