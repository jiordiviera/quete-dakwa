module.exports = {
  apps: [{
    name: "quete-dakwa",
    cwd: "/opt/apps/quete-dakwa/src",
    script: "node_modules/next/dist/bin/next",
    args: "start -p 18710 -H 127.0.0.1",
    env: { NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    max_restarts: 10,
  }],
};
