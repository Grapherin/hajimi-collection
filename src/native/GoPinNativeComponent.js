// @flow
// No name, address or image is passed to the native map marker.
import { codegenNativeComponent } from 'react-native';
import type { ColorValue, HostComponent, ViewProps } from 'react-native';
import type { BubblingEventHandler, Double } from 'react-native/Libraries/Types/CodegenTypes';

type NativeProps = $ReadOnly<{
  ...ViewProps,
  coordinate: $ReadOnly<{ latitude: Double; longitude: Double }>;
  identifier: string;
  pinColor?: ColorValue;
  onPress?: BubblingEventHandler<$ReadOnly<{ id: string }>>;
}>;
export default (codegenNativeComponent<NativeProps>('RNMapsMarker'): HostComponent<NativeProps>);
