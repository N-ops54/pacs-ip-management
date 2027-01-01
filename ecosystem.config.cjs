module.exports = {
  apps: [
    {
      name: 'pacs-ip-api',
      cwd: '/home/node/nandini_projects/pacs-ip-management/backend',
      script: 'src/server.js',
      autorestart: true,
      max_memory_restart: '300M',
    },
  ],
};
