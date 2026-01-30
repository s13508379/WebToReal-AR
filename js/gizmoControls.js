

class TransformGizmo {
    constructor(scene, camera, renderer) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.selectedObject = null;
        this.isActive = false;
        
        this.gizmoGroup = null;
        this.translateHandles = {};
        this.rotateHandles = {};
        this.scaleHandles = {};
        
        this.isDragging = false;
        this.dragMode = null; 
        this.dragAxis = null; 
        this.dragStart = new THREE.Vector3();
        this.dragCurrent = new THREE.Vector3();
        this.initialTransform = {};
        
        this.gizmoSize = 1;
        this.handleSize = 0.15;
        this.colors = {
            x: 0xff4444, 
            y: 0x44ff44, 
            z: 0x4444ff, 
            selected: 0xffff00, 
            center: 0xffffff, 
            hover: 0xffaa00 
        };
        
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        
        this.init();
        this.setupEventListeners();
    }
    
    init() {
        this.createGizmo();
    }
    
    createGizmo() {
        this.gizmoGroup = new THREE.Group();
        this.gizmoGroup.name = 'TransformGizmo';
        this.gizmoGroup.visible = false;
        
        this.createTranslateHandles();
        this.createRotateHandles();
        this.createScaleHandles();
        
        this.setMode('translate');
        
        this.scene.add(this.gizmoGroup);
    }
    
    createTranslateHandles() {
        const group = new THREE.Group();
        group.name = 'TranslateHandles';
        
        const arrowGeometry = new THREE.ConeGeometry(0.08, 0.25, 12);
        const shaftGeometry = new THREE.CylinderGeometry(0.025, 0.025, 1.0, 12);
        
        const xArrowMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.x,
            transparent: true,
            opacity: 0.9
        });
        const xShaftMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.x,
            transparent: true,
            opacity: 0.8
        });
        
        const xArrow = new THREE.Mesh(arrowGeometry, xArrowMaterial);
        const xShaft = new THREE.Mesh(shaftGeometry, xShaftMaterial);
        xArrow.position.set(1.2, 0, 0);
        xArrow.rotation.z = -Math.PI / 2;
        xShaft.position.set(0.6, 0, 0);
        xShaft.rotation.z = Math.PI / 2;
        
        const xGroup = new THREE.Group();
        xGroup.add(xArrow, xShaft);
        xGroup.userData = { axis: 'x', mode: 'translate' };
        
        const yArrowMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.y,
            transparent: true,
            opacity: 0.9
        });
        const yShaftMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.y,
            transparent: true,
            opacity: 0.8
        });
        
        const yArrow = new THREE.Mesh(arrowGeometry, yArrowMaterial);
        const yShaft = new THREE.Mesh(shaftGeometry, yShaftMaterial);
        yArrow.position.set(0, 1.2, 0);
        yShaft.position.set(0, 0.6, 0);
        
        const yGroup = new THREE.Group();
        yGroup.add(yArrow, yShaft);
        yGroup.userData = { axis: 'y', mode: 'translate' };
        
        const zArrowMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.z,
            transparent: true,
            opacity: 0.9
        });
        const zShaftMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.z,
            transparent: true,
            opacity: 0.8
        });
        
        const zArrow = new THREE.Mesh(arrowGeometry, zArrowMaterial);
        const zShaft = new THREE.Mesh(shaftGeometry, zShaftMaterial);
        zArrow.position.set(0, 0, 1.2);
        zArrow.rotation.x = Math.PI / 2;
        zShaft.position.set(0, 0, 0.6);
        zShaft.rotation.x = Math.PI / 2;
        
        const zGroup = new THREE.Group();
        zGroup.add(zArrow, zShaft);
        zGroup.userData = { axis: 'z', mode: 'translate' };
        
        const planeGeometry = new THREE.PlaneGeometry(0.4, 0.4);
        
        const xyPlane = new THREE.Mesh(planeGeometry, new THREE.MeshBasicMaterial({ 
            color: this.colors.z, 
            transparent: true, 
            opacity: 0.2,
            side: THREE.DoubleSide
        }));
        xyPlane.position.set(0.4, 0.4, 0);
        xyPlane.userData = { axis: 'xy', mode: 'translate' };
        
        const xzPlane = new THREE.Mesh(planeGeometry, new THREE.MeshBasicMaterial({ 
            color: this.colors.y, 
            transparent: true, 
            opacity: 0.2,
            side: THREE.DoubleSide
        }));
        xzPlane.position.set(0.4, 0, 0.4);
        xzPlane.rotation.x = Math.PI / 2;
        xzPlane.userData = { axis: 'xz', mode: 'translate' };
        
        const yzPlane = new THREE.Mesh(planeGeometry, new THREE.MeshBasicMaterial({ 
            color: this.colors.x, 
            transparent: true, 
            opacity: 0.2,
            side: THREE.DoubleSide
        }));
        yzPlane.position.set(0, 0.4, 0.4);
        yzPlane.rotation.y = Math.PI / 2;
        yzPlane.userData = { axis: 'yz', mode: 'translate' };
        
        group.add(xGroup, yGroup, zGroup, xyPlane, xzPlane, yzPlane);
        this.translateHandles = group;
        this.gizmoGroup.add(group);
    }
    
    createRotateHandles() {
        const group = new THREE.Group();
        group.name = 'RotateHandles';
        
        const ringGeometry = new THREE.TorusGeometry(1.1, 0.035, 12, 48);
        
        const xRingMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.x,
            transparent: true,
            opacity: 0.85
        });
        const xRing = new THREE.Mesh(ringGeometry, xRingMaterial);
        xRing.rotation.y = Math.PI / 2;
        xRing.userData = { axis: 'x', mode: 'rotate' };
        const yRingMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.y,
            transparent: true,
            opacity: 0.85
        });
        const yRing = new THREE.Mesh(ringGeometry, yRingMaterial);
        yRing.rotation.x = Math.PI / 2;
        yRing.userData = { axis: 'y', mode: 'rotate' };
        
        const zRingMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.z,
            transparent: true,
            opacity: 0.85
        });
        const zRing = new THREE.Mesh(ringGeometry, zRingMaterial);
        zRing.userData = { axis: 'z', mode: 'rotate' };
        
        group.add(xRing, yRing, zRing);
        this.rotateHandles = group;
        this.gizmoGroup.add(group);
    }
    
    createScaleHandles() {
        const group = new THREE.Group();
        group.name = 'ScaleHandles';
        
        const cubeGeometry = new THREE.BoxGeometry(0.12, 0.12, 0.12);
        const lineGeometry = new THREE.CylinderGeometry(0.015, 0.015, 1.0, 12);
        
        const xCubeMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.x,
            transparent: true,
            opacity: 0.9
        });
        const xLineMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.x,
            transparent: true,
            opacity: 0.8
        });
        
        const xCube = new THREE.Mesh(cubeGeometry, xCubeMaterial);
        const xLine = new THREE.Mesh(lineGeometry, xLineMaterial);
        xCube.position.set(1.2, 0, 0);
        xLine.position.set(0.6, 0, 0);
        xLine.rotation.z = Math.PI / 2;
        
        const xGroup = new THREE.Group();
        xGroup.add(xCube, xLine);
        xGroup.userData = { axis: 'x', mode: 'scale' };
        
        const yCubeMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.y,
            transparent: true,
            opacity: 0.9
        });
        const yLineMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.y,
            transparent: true,
            opacity: 0.8
        });
        
        const yCube = new THREE.Mesh(cubeGeometry, yCubeMaterial);
        const yLine = new THREE.Mesh(lineGeometry, yLineMaterial);
        yCube.position.set(0, 1.2, 0);
        yLine.position.set(0, 0.6, 0);
        
        const yGroup = new THREE.Group();
        yGroup.add(yCube, yLine);
        yGroup.userData = { axis: 'y', mode: 'scale' };
        
        const zCubeMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.z,
            transparent: true,
            opacity: 0.9
        });
        const zLineMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.z,
            transparent: true,
            opacity: 0.8
        });
        
        const zCube = new THREE.Mesh(cubeGeometry, zCubeMaterial);
        const zLine = new THREE.Mesh(lineGeometry, zLineMaterial);
        zCube.position.set(0, 0, 1.2);
        zLine.position.set(0, 0, 0.6);
        zLine.rotation.x = Math.PI / 2;
        
        const zGroup = new THREE.Group();
        zGroup.add(zCube, zLine);
        zGroup.userData = { axis: 'z', mode: 'scale' };
        
        const centerCubeMaterial = new THREE.MeshBasicMaterial({ 
            color: this.colors.center,
            transparent: true,
            opacity: 0.9
        });
        const centerCube = new THREE.Mesh(cubeGeometry, centerCubeMaterial);
        centerCube.scale.setScalar(1.8);
        centerCube.userData = { axis: 'xyz', mode: 'scale' };
        
        group.add(xGroup, yGroup, zGroup, centerCube);
        this.scaleHandles = group;
        this.gizmoGroup.add(group);
    }
    
    setMode(mode) {
        this.currentMode = mode;
        
        this.translateHandles.visible = false;
        this.rotateHandles.visible = false;
        this.scaleHandles.visible = false;
        
        switch (mode) {
            case 'translate':
                this.translateHandles.visible = true;
                break;
            case 'rotate':
                this.rotateHandles.visible = true;
                break;
            case 'scale':
                this.scaleHandles.visible = true;
                break;
        }
    }
    
    selectObject(object) {
        this.selectedObject = object;
        
        if (object) {
            this.isActive = true;
            this.gizmoGroup.visible = true;
            this.updateGizmoPosition();
            this.updateGizmoScale();
        } else {
            this.isActive = false;
            this.gizmoGroup.visible = false;
        }
    }
    
    updateGizmoPosition() {
        if (this.selectedObject) {
            this.gizmoGroup.position.copy(this.selectedObject.position);
            this.gizmoGroup.rotation.copy(this.selectedObject.rotation);
        }
    }
    
    updateGizmoScale() {
        if (this.selectedObject && this.camera) {
            const distance = this.camera.position.distanceTo(this.gizmoGroup.position);
            const scale = Math.max(0.1, distance * 0.08); 
            this.gizmoGroup.scale.setScalar(scale);
        }
    }
    
    setupEventListeners() {
        this.renderer.domElement.addEventListener('mousedown', this.onMouseDown.bind(this));
        this.renderer.domElement.addEventListener('mousemove', this.onMouseMove.bind(this));
        this.renderer.domElement.addEventListener('mouseup', this.onMouseUp.bind(this));
        
        document.addEventListener('keydown', this.onKeyDown.bind(this));
    }
    
    onMouseDown(event) {
        if (!this.isActive) return;
        
        this.updateMousePosition(event);
        
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.gizmoGroup, true);
        
        if (intersects.length > 0) {
            const intersectedObject = intersects[0].object;
            let handle = intersectedObject;
            
            while (handle && !handle.userData.mode) {
                handle = handle.parent;
            }
            
            if (handle && handle.userData.mode) {
                this.isDragging = true;
                this.dragMode = handle.userData.mode;
                this.dragAxis = handle.userData.axis;
                
                this.initialTransform = {
                    position: this.selectedObject.position.clone(),
                    rotation: this.selectedObject.rotation.clone(),
                    scale: this.selectedObject.scale.clone()
                };
                
                this.getDragPoint(event, this.dragStart);
                
                event.stopPropagation();
                event.preventDefault();
                
                console.log(`Started dragging: ${this.dragMode} - ${this.dragAxis}`);
                
                return true; 
            }
        }
        
        return false; 
    }
    
    onMouseMove(event) {
        if (!this.isActive) return;
        
        this.updateMousePosition(event);
        
        if (this.isDragging) {
            this.getDragPoint(event, this.dragCurrent);
            this.updateTransform();
            event.stopPropagation();
            event.preventDefault();
            return true; 
        } else {
            this.updateHover();
            return false;
        }
    }
    
    onMouseUp(event) {
        if (this.isDragging) {
            this.isDragging = false;
            this.dragMode = null;
            this.dragAxis = null;
                
            this.updateGizmoPosition();
            
            console.log('Stopped dragging');
            event.stopPropagation();
            event.preventDefault();
            return true;
        }
        
        return false;
    }
    
    onKeyDown(event) {
        if (!this.isActive) return;
        
        switch (event.key.toLowerCase()) {
            case 'g': 
            case 't':
                this.setMode('translate');
                break;
            case 'r': 
                this.setMode('rotate');
                break;
            case 's': 
                this.setMode('scale');
                break;
        }
    }
    
    updateMousePosition(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    }
    
    getDragPoint(event, target) {
        // Get 3D point for dragging based on current mode and axis
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        // Create a plane for intersection based on drag mode and axis
        const plane = new THREE.Plane();
        const planeNormal = new THREE.Vector3();
        
        switch (this.dragAxis) {
            case 'x':
                planeNormal.set(0, 1, 0); 
                break;
            case 'y':
                planeNormal.set(1, 0, 0); 
                break;
            case 'z':
                planeNormal.set(0, 1, 0);
                break;
            case 'xy':
                planeNormal.set(0, 0, 1);
                break;
            case 'xz':
                planeNormal.set(0, 1, 0);
                break;
            case 'yz':
                planeNormal.set(1, 0, 0); 
                break;
            default:
                planeNormal.copy(this.camera.position).normalize();
                break;
        }
        
        plane.setFromNormalAndCoplanarPoint(planeNormal, this.selectedObject.position);
        this.raycaster.ray.intersectPlane(plane, target);
    }
    
    updateTransform() {
        if (!this.selectedObject || !this.isDragging) return;
        
        const delta = new THREE.Vector3().subVectors(this.dragCurrent, this.dragStart);
        
        switch (this.dragMode) {
            case 'translate':
                this.updateTranslation(delta);
                break;
            case 'rotate':
                this.updateRotation(delta);
                break;
            case 'scale':
                this.updateScale(delta);
                break;
        }
        
        // Update UI controls if they exist
        this.updateUIControls();
    }
    
    updateTranslation(delta) {
        const position = this.initialTransform.position.clone();
        
        switch (this.dragAxis) {
            case 'x':
                position.x += delta.x;
                break;
            case 'y':
                position.y += delta.y;
                break;
            case 'z':
                position.z += delta.z;
                break;
            case 'xy':
                position.x += delta.x;
                position.y += delta.y;
                break;
            case 'xz':
                position.x += delta.x;
                position.z += delta.z;
                break;
            case 'yz':
                position.y += delta.y;
                position.z += delta.z;
                break;
        }
        
        this.selectedObject.position.copy(position);
    }
    
    updateRotation(delta) {
        const rotation = this.initialTransform.rotation.clone();
        const rotationSpeed = 0.01;
        
        switch (this.dragAxis) {
            case 'x':
                rotation.x += delta.y * rotationSpeed;
                break;
            case 'y':
                rotation.y += delta.x * rotationSpeed;
                break;
            case 'z':
                rotation.z += delta.x * rotationSpeed;
                break;
        }
        
        this.selectedObject.rotation.copy(rotation);
    }
    
    updateScale(delta) {
        const scale = this.initialTransform.scale.clone();
        const scaleSpeed = 0.01;
        const scaleDelta = (delta.x + delta.y) * scaleSpeed;
        
        switch (this.dragAxis) {
            case 'x':
                scale.x = Math.max(0.1, scale.x + scaleDelta);
                break;
            case 'y':
                scale.y = Math.max(0.1, scale.y + scaleDelta);
                break;
            case 'z':
                scale.z = Math.max(0.1, scale.z + scaleDelta);
                break;
            case 'xyz':
                const uniformScale = Math.max(0.1, scale.x + scaleDelta);
                scale.setScalar(uniformScale);
                break;
        }
        
        this.selectedObject.scale.copy(scale);
    }
    
    updateHover() {
        // Enhanced highlight handles on hover
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.gizmoGroup, true);
        
        // Reset all materials
        this.resetHandleColors();
        
        if (intersects.length > 0) {
            const intersectedObject = intersects[0].object;
            let handle = intersectedObject;
            
            // Find the handle with userData
            while (handle && !handle.userData.mode) {
                handle = handle.parent;
            }
            
            if (handle && handle.userData.axis) {
                // Enhanced hover effect
                this.highlightHandle(handle.userData.axis, true);
                this.renderer.domElement.style.cursor = 'grab';
            }
        } else {
            this.renderer.domElement.style.cursor = 'default';
        }
    }
    
    highlightHandle(axis, isHover = false) {
        const color = isHover ? this.colors.hover : this.colors.selected;
        
        this.gizmoGroup.traverse((child) => {
            if (child.material && child.userData.axis === axis) {
                child.material.color.setHex(color);
                if (isHover) {
                    child.material.opacity = 1.0;
                }
            }
        });
    }
    
    resetHandleColors() {
        // Reset all handle colors to original with enhanced visual feedback
        this.gizmoGroup.traverse((child) => {
            if (child.material && child.userData.axis) {
                // Reset opacity
                child.material.opacity = child.material.transparent ? 
                    (child.userData.mode === 'translate' ? 0.9 : 0.85) : 1.0;
                
                switch (child.userData.axis) {
                    case 'x':

                    case 'xz':
                        child.material.color.setHex(this.colors.x);
                        break;
                    case 'y':
                    case 'yz':
                        child.material.color.setHex(this.colors.z);
                        break;
                    case 'z':
                    case 'xy':
                        child.material.color.setHex(this.colors.y);
                        break;
                    case 'xyz':
                        child.material.color.setHex(this.colors.center);
                        break;
                }
            }
        });
    }
    
    updateUIControls() {
        // Update UI input fields to reflect current transform
        if (this.selectedObject) {
            // Find the corresponding layer to check if it has an active animation
            let correspondingLayer = null;
            if (typeof imageLayers !== 'undefined') {
                correspondingLayer = imageLayers.find(layer => layer.mesh === this.selectedObject);
            }
            
            // Don't update UI controls if layer has an active animation
            // This preserves the user's original settings in the Image Controls panel
            if (correspondingLayer && correspondingLayer.animation) {
                return;
            }
            
            const pos = this.selectedObject.position;
            const rot = this.selectedObject.rotation;
            const scale = this.selectedObject.scale;
            
            // Update position controls
            const xPos = document.getElementById('xPos');
            const yPos = document.getElementById('yPos');
            const zPos = document.getElementById('zPos');
            
            if (xPos) xPos.value = pos.x.toFixed(2);
            if (yPos) yPos.value = pos.y.toFixed(2);
            if (zPos) zPos.value = pos.z.toFixed(2);
            
            // Update rotation controls
            const rotX = document.getElementById('rotX');
            const rotY = document.getElementById('rotY');
            const rotZ = document.getElementById('rotZ');
            
            if (rotX) rotX.value = (rot.x * 180 / Math.PI).toFixed(1);
            if (rotY) rotY.value = (rot.y * 180 / Math.PI).toFixed(1);
            if (rotZ) rotZ.value = (rot.z * 180 / Math.PI).toFixed(1);
            
            // Update scale control (use average scale)
            const scaleInput = document.getElementById('scale');
            if (scaleInput) {
                const avgScale = (scale.x + scale.y + scale.z) / 3;
                scaleInput.value = avgScale.toFixed(2);
            }
        }
    }
    
    update() {
        if (this.isActive) {
            this.updateGizmoScale();
        }
    }
    
    dispose() {
        // Clean up event listeners
        this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown.bind(this));
        this.renderer.domElement.removeEventListener('mousemove', this.onMouseMove.bind(this));
        this.renderer.domElement.removeEventListener('mouseup', this.onMouseUp.bind(this));
        document.removeEventListener('keydown', this.onKeyDown.bind(this));
        
        // Remove from scene
        this.scene.remove(this.gizmoGroup);
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TransformGizmo;
}
