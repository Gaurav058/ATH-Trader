module.exports = {
  apps: [
    {
      name: 'aeronex-api',
      cwd: './aeronex-api',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4103',
      interpreter: 'node',
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '4103'
      },
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      watch: false,
      max_memory_restart: '512M',
      error_file: './logs/aeronex-api-error.log',
      out_file: './logs/aeronex-api-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'aeronex-broker',
      cwd: './aeronex-broker-terminal',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4100',
      interpreter: 'node',
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '4100'
      },
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      watch: false,
      max_memory_restart: '512M',
      error_file: './logs/aeronex-broker-error.log',
      out_file: './logs/aeronex-broker-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'aeronex-client',
      cwd: './aeronex-client-terminal',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4101',
      interpreter: 'node',
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '4101'
      },
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      watch: false,
      max_memory_restart: '512M',
      error_file: './logs/aeronex-client-error.log',
      out_file: './logs/aeronex-client-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'aeronex-infraos',
      cwd: './aeronex-infraos',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4102',
      interpreter: 'node',
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '4102'
      },
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      watch: false,
      max_memory_restart: '512M',
      error_file: './logs/aeronex-infraos-error.log',
      out_file: './logs/aeronex-infraos-out.log',
      merge_logs: true,
      time: true
    }
  ]
};
