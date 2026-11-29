// three.js 0.187 (import map 'three' → cdnjs). Every module imports THREE from here, so this runs before any scene code.
import * as THREE from 'three';
THREE.ColorManagement.enabled=false;   // r128 look: hex/Color values are linear, no sRGB→linear conversion
export * from 'three';
