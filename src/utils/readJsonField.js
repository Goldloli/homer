const isObject = (value) => value !== null && typeof value === "object";

export default function readJsonField(data, field) {
  if (!isObject(data) || field == null || field === "") {
    return undefined;
  }
  const key = String(field);
  if (Object.hasOwn(data, key)) {
    return data[key];
  }
  return key
    .split(".")
    .reduce(
      (value, name) =>
        isObject(value) && Object.hasOwn(value, name) ? value[name] : undefined,
      data,
    );
}
