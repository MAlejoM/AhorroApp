export function getTestDatabaseUrls() {
  return {
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_test',
    logsDatabaseUrl:
      process.env.LOGS_DATABASE_URL ??
      'postgresql://ahorro:ahorro@localhost:5437/ahorroapp_logs_test',
  };
}
