const { withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * Ensures UnrarKit and all CocoaPods targets compile cleanly on Xcode 16+
 * without signing errors or legacy C/C++ warning-as-error failures.
 */
module.exports = function withXcode16PodFix(config) {
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      const podfilePath = path.join(modConfig.modRequest.platformProjectRoot, 'Podfile');
      if (!fs.existsSync(podfilePath)) return modConfig;

      let podfile = fs.readFileSync(podfilePath, 'utf8');
      if (podfile.includes('# KOMIPAD_XCODE16_FIX')) {
        return modConfig;
      }

      const snippet = `
    # KOMIPAD_XCODE16_FIX
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |bc|
        bc.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
        bc.build_settings['ENABLE_USER_SCRIPT_SANDBOXING'] = 'NO'
        if bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 16.0
          bc.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '16.0'
        end
        if target.name.start_with?('UnrarKit')
          bc.build_settings['GCC_WARN_INHIBIT_ALL_WARNINGS'] = 'YES'
          bc.build_settings['OTHER_CFLAGS'] = '$(inherited) -Wno-implicit-function-declaration -Wno-int-conversion -Wno-deprecated-declarations'
          bc.build_settings['OTHER_CPLUSPLUSFLAGS'] = '$(inherited) -Wno-deprecated-declarations -Wno-register'
        end
      end
    end
`;

      if (podfile.includes('post_install do |installer|')) {
        podfile = podfile.replace(
          'post_install do |installer|',
          `post_install do |installer|\n${snippet}`
        );
      } else {
        podfile += `\npost_install do |installer|\n${snippet}\nend\n`;
      }

      fs.writeFileSync(podfilePath, podfile, 'utf8');
      return modConfig;
    },
  ]);
};
