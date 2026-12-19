/** Hand-written OpenAPI 3.0 description of the public API, served at /api/openapi.json and rendered at /api-docs. */
const yearParam = { name: "year", in: "query", schema: { type: "integer" }, description: "Reporting year (defaults to the latest loaded)." };
const notice = { demo: { type: "boolean" }, notice: { type: "string", nullable: true, example: "Demo data — not official statistics" } };

export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "NEIP public API",
    version: "0.1.0",
    description:
      "Read-only JSON API behind the NEIP prototype dashboard. Every response carries `demo` / `notice` fields: while a synthetic dataset is active the values are fictional and must not be cited. Admin endpoints (/api/admin/*) require a signed-in session and are not listed here.",
  },
  paths: {
    "/api/health": { get: { summary: "Service and database health", tags: ["System"], responses: { "200": { description: "OK" }, "503": { description: "Database unavailable" } } } },
    "/api/indicators": { get: { summary: "Indicator catalogue", tags: ["Data"], responses: { "200": { description: "Indicators with units and descriptions" } } } },
    "/api/states": {
      get: {
        summary: "All states with every indicator for one year",
        tags: ["Data"],
        parameters: [yearParam, { name: "indicator", in: "query", schema: { type: "string" }, description: "Adds a summary (mean, population-weighted mean, median, min, max) for this indicator." }],
        responses: { "200": { description: "State table", content: { "application/json": { schema: { type: "object", properties: { ...notice, year: { type: "integer" }, years: { type: "array", items: { type: "integer" } }, states: { type: "array", items: { type: "object" } } } } } } }, "400": { description: "Unknown indicator" } },
      },
    },
    "/api/states/{code}": {
      get: {
        summary: "One state: values, national rank, national mean, nearest states (PostGIS) and projects",
        tags: ["Data"],
        parameters: [{ name: "code", in: "path", required: true, schema: { type: "string", example: "NG-24" } }, yearParam],
        responses: { "200": { description: "State detail" }, "404": { description: "Unknown state" } },
      },
    },
    "/api/compare": {
      get: {
        summary: "Side-by-side values for 2–5 states",
        tags: ["Data"],
        parameters: [
          { name: "states", in: "query", required: true, schema: { type: "string", example: "NG-24,NG-19" }, description: "Comma-separated state codes." },
          { name: "indicators", in: "query", schema: { type: "string" }, description: "Comma-separated indicator codes (default: all)." },
          yearParam,
        ],
        responses: { "200": { description: "Comparison" }, "400": { description: "Bad selection" } },
      },
    },
    "/api/projects": {
      get: {
        summary: "Demonstration projects with optional filters",
        tags: ["Data"],
        parameters: [
          { name: "state", in: "query", schema: { type: "string" }, description: "State code." },
          { name: "status", in: "query", schema: { type: "string", enum: ["Operational", "Under construction", "Planned", "Needs verification"] } },
          { name: "type", in: "query", schema: { type: "string" } },
        ],
        responses: { "200": { description: "Projects and totals" } },
      },
    },
    "/api/locate": {
      get: {
        summary: "Nearest state reference points and projects within a radius of a point",
        tags: ["Geography (PostGIS)"],
        description: "Uses ST_Distance on geography for true distances and ST_DWithin for the radius search.",
        parameters: [
          { name: "lat", in: "query", required: true, schema: { type: "number", example: 6.5244 } },
          { name: "lng", in: "query", required: true, schema: { type: "number", example: 3.3792 } },
          { name: "radiusKm", in: "query", schema: { type: "number", default: 50, maximum: 300 } },
        ],
        responses: { "200": { description: "Nearest states and nearby projects" }, "400": { description: "Bad coordinates" } },
      },
    },
    "/api/export": {
      get: {
        summary: "CSV download",
        tags: ["Data"],
        parameters: [{ name: "type", in: "query", schema: { type: "string", enum: ["states", "projects"], default: "states" } }, yearParam],
        responses: { "200": { description: "text/csv", content: { "text/csv": {} } } },
      },
    },
  },
} as const;
