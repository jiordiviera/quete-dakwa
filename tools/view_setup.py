"""Interactive viewing: Material Preview shading, long clip distance, start from the aerial camera."""
import bpy
def setup():
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type != 'VIEW_3D': continue
            sp = area.spaces.active
            sp.shading.type = 'MATERIAL'; sp.clip_end = 5000
            sp.overlay.show_floor = False; sp.overlay.show_extras = False
            cam = bpy.data.objects.get('CAM_AERIAL')
            if cam:
                bpy.context.scene.camera = cam
                sp.region_3d.view_perspective = 'CAMERA'
    return None
bpy.app.timers.register(setup, first_interval=1.0)
