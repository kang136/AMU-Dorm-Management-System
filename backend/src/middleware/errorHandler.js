export function errorHandler(error, _req, res, _next) {
  console.error(error);
  if (error.code === "23505" || error.code === "23503") {
    return res.status(409).json({
      error: {
        code: "CONFLICT",
        message: "This change conflicts with an existing record.",
      },
    });
  }
  if (error.code === "23514" || error.code === "22P02") {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "One or more values are not valid.",
      },
    });
  }
  res.status(500).json({
    error: {
      code: "SERVER_ERROR",
      message: "The server could not complete the request.",
    },
  });
}
