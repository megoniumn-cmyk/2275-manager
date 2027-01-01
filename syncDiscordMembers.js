// The legacy direct writer must not run after the STEP5 identity migration.
console.error('旧Discord同期CLIは廃止されました。Webのメンバー管理 > Discord連携を使用してください。');
process.exitCode = 1;
