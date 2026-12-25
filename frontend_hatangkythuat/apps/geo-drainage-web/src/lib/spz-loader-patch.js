const path = require("path");

module.exports = function (source) {
  return source.replace(
    /import\.meta\.url/g,
    '(typeof window !== "undefined" ? window.location.href : "file:///")',
  );
};
