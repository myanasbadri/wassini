/** Validate req[part] with a zod schema and replace it with the parsed value. */
export const validate = (schema, part = 'body') => (req, _res, next) => {
  const parsed = schema.parse(req[part] ?? {});
  if (part === 'query') {
    // Express 5 makes req.query a getter; keep the parsed value separately.
    req.validQuery = parsed;
  } else {
    req[part] = parsed;
  }
  next();
};
