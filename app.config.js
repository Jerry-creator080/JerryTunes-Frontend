module.exports = ({ config }) => {
  if (process.env.JERRYTUNES_LOCAL_TEST === '1') {
    return {
      ...config,
      name: 'JerryTunes Local',
      updates: {
        ...(config.updates || {}),
        enabled: false,
      },
      android: {
        ...(config.android || {}),
        package: 'com.jerrytunes.app.localtest',
      },
    };
  }

  if (process.env.JERRYTUNES_TEST_BUILD === '1') {
    return {
      ...config,
      name: 'JerryTunes Test',
      updates: {
        ...(config.updates || {}),
        enabled: false,
      },
      android: {
        ...(config.android || {}),
        package: 'com.jerrytunes.app.test',
      },
    };
  }

  return config;
};
