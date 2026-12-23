const http = require("node:http");

class BookingRepository {
  constructor() {
    this.bookings = [
      { id: 1, supplierId: "supplier-a", guest: "Asha", status: "confirmed" },
      { id: 2, supplierId: "supplier-b", guest: "Rohan", status: "confirmed" },
      { id: 3, supplierId: "supplier-a", guest: "Neha", status: "pending" },
      { id: 4, supplierId: "supplier-a", guest: "Amit", status: "confirmed" },
    ];
  }

  listForSupplier(supplierId, { cursor, limit }) {
    const matching = this.bookings
      .filter(
        (booking) => booking.supplierId === supplierId && booking.id > cursor,
      )
      .sort((a, b) => a.id - b.id);
    const items = matching.slice(0, limit);
    return {
      items,
      nextCursor: matching.length > limit ? items[items.length - 1].id : null,
    };
  }
}

class BookingService {
  constructor(repository) {
    this.repository = repository;
  }
  list(supplierId, pagination) {
    return this.repository.listForSupplier(supplierId, pagination);
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function parseInteger(value, fallback, min, max) {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max
    ? number
    : null;
}

const service = new BookingService(new BookingRepository());
const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method !== "GET" || url.pathname !== "/bookings") {
      return sendJson(res, 404, { error: "Not Found" });
    }
    const supplierId = url.searchParams.get("supplierId");
    const limit = parseInteger(url.searchParams.get("limit"), 20, 1, 100);
    const cursor = parseInteger(
      url.searchParams.get("cursor"),
      0,
      0,
      Number.MAX_SAFE_INTEGER,
    );
    if (!supplierId || limit === null || cursor === null) {
      return sendJson(res, 400, {
        error: "Invalid supplierId, limit or cursor",
      });
    }
    const page = service.list(supplierId, { cursor, limit });
    return sendJson(res, 200, {
      bookings: page.items,
      nextCursor: page.nextCursor,
    });
  } catch (error) {
    console.error("Booking fetch Failed", error);
    return sendJson(res, 500, { error: "Unable to fetch boookings" });
  }
});

server.listen(3000, () => console.log("Listening on http://localhost:3000"));
