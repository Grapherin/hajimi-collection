// @flow
// Narrow JS binding to the Apple provider already compiled into Expo Go 58.
// Keep the Fabric names and event kinds in sync with react-native-maps 1.29.11.
import { codegenNativeComponent } from 'react-native';
import type { HostComponent, ViewProps } from 'react-native';
import type { BubblingEventHandler, DirectEventHandler, Double } from 'react-native/Libraries/Types/CodegenTypes';

type Region = $ReadOnly<{
  latitude: Double;
  longitude: Double;
  latitudeDelta: Double;
  longitudeDelta: Double;
}>;
type NativeProps = $ReadOnly<{
  ...ViewProps,
  initialRegion: Region;
  showsUserLocation?: boolean;
  followsUserLocation?: boolean;
  rotateEnabled?: boolean;
  pitchEnabled?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  onMapReady?: DirectEventHandler<null>;
  onRegionChangeComplete?: DirectEventHandler<$ReadOnly<{
    region: { latitudeDelta: Double };
  }>>;
  onLongPress?: BubblingEventHandler<$ReadOnly<{
    coordinate: { latitude: Double; longitude: Double };
  }>>;
}>;
export default (codegenNativeComponent<NativeProps>('RNMapsMapView'): HostComponent<NativeProps>);
