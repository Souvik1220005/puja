window.addEventListener('load', () => {
    const splashScreen = document.getElementById('splash-screen');
    setTimeout(() => {
        if (splashScreen) {
            splashScreen.classList.add('hidden');
        }
    }, 500);
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js')
            .then(registration => {
                console.log('Service Worker registered with scope:', registration.scope);
            })
            .catch(err => {
                console.error('Service Worker registration failed:', err);
            });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    let allPandals = [];
    let myPujoPlan = JSON.parse(localStorage.getItem('myPujoPlan_v7')) || {
        Chaturthi: [], Panchami: [], Shashthi: [], Saptami: [], Ashtami: [], Navami: [], Dashami: []
    };
    let leafletMap;
    let routeMap;
    let leafletMarkers = [];
    let userLocationMarker, userLocationCircle;
    
    // NEW: Install prompt variables
    let deferredPrompt;
    const installModal = document.getElementById('install-modal');
    const installBtn = document.getElementById('install-btn');

    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const pandalListEl = document.getElementById('pandalList');
    const searchInput = document.getElementById('searchInput');
    const regionFilter = document.getElementById('regionFilter');
    const tagFilter = document.getElementById('tagFilter');
    const planCountEl = document.getElementById('planCount');
    const showRouteModalBtn = document.getElementById('showRouteModalBtn');
    const mapModal = document.getElementById('mapModal');
    const googleMapsLink = document.getElementById('googleMapsLink');
    const pandalDetailModal = document.getElementById('pandalDetailModal');
    const pandalDetailContent = document.getElementById('pandalDetailContent');
    const sharePlanBtn = document.getElementById('sharePlanBtn');
    const bestPlanContainer = document.getElementById('bestPlanContainer');

    async function initializeApp() {
        initLeafletMap();
        initNavigation();
        await fetchData();
        populateFilters();
        displayPandals();
        initItineraryPlanner();
        updateTotalPlanCount();
        initModals();
        sharePlanBtn.addEventListener('click', handleSharePlan);
        displayBestPlan();
        initEssentials();
        initInstallPrompt(); // ADDED
    }
    
    // NEW: Function to handle PWA install prompt
    function initInstallPrompt() {
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            installModal.classList.add('visible');
        });

        installBtn.addEventListener('click', async () => {
            if (deferredPrompt) {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    console.log('User accepted the install prompt');
                } else {
                    console.log('User dismissed the install prompt');
                }
                deferredPrompt = null;
                installModal.classList.remove('visible');
            }
        });
    }

    function initLeafletMap() {
        leafletMap = L.map('map').setView([22.5726, 88.3639], 12);
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
            attribution: '© OpenStreetMap © CARTO'
        }).addTo(leafletMap);

        leafletMap.locate({ setView: true, maxZoom: 15, watch: true });

        leafletMap.on('locationfound', function(e) {
            if (userLocationMarker) leafletMap.removeLayer(userLocationMarker);
            if (userLocationCircle) leafletMap.removeLayer(userLocationCircle);

            const radius = e.accuracy;
            userLocationMarker = L.marker(e.latlng).addTo(leafletMap)
                .bindPopup(`You are here`).openPopup();
            userLocationCircle = L.circle(e.latlng, radius, {
                color: '#136AEC',
                fillColor: '#136AEC',
                fillOpacity: 0.15,
                weight: 2,
                opacity: 0.5
            }).addTo(leafletMap);
        });

        leafletMap.on('locationerror', function(e) {
            console.warn("Could not get user location: " + e.message);
        });
    }

    function initNavigation() {
        navButtons.forEach(button => {
            button.addEventListener('click', () => {
                navButtons.forEach(btn => btn.classList.remove('active'));
                tabContents.forEach(content => content.classList.remove('active'));
                button.classList.add('active');
                const activeTab = document.getElementById(button.dataset.tab);
                activeTab.classList.add('active');
                if (button.dataset.tab === 'directoryTab') {
                    setTimeout(() => leafletMap.invalidateSize(), 10);
                }
            });
        });
    }

    async function fetchData() {
        try {
            const response = await fetch('pandals.json');
            allPandals = await response.json();
        } catch (error) { console.error("Failed to load pandal data", error); }
    }

    function populateFilters() {
        const regions = ['All Regions', ...new Set(allPandals.map(p => p.region))];
        const tags = ['All Types', ...new Set(allPandals.flatMap(p => p.tags || []))];
        regionFilter.innerHTML = regions.map(r => `<option value="${r}">${r}</option>`).join('');
        tagFilter.innerHTML = tags.map(t => `<option value="${t}">${t}</option>`).join('');
        [searchInput, regionFilter, tagFilter].forEach(el => el.addEventListener('input', displayPandals));
    }

    function displayPandals() {
        leafletMarkers.forEach(marker => marker.removeFrom(leafletMap));
        leafletMarkers = [];
        pandalListEl.innerHTML = '';
        const filtered = allPandals.filter(pandal =>
            (regionFilter.value === 'All Regions' || pandal.region === regionFilter.value) &&
            (tagFilter.value === 'All Types' || (pandal.tags && pandal.tags.includes(tagFilter.value))) &&
            (pandal.name.toLowerCase().includes(searchInput.value.toLowerCase()))
        );
        const customIcon = L.divIcon({ className: 'custom-pandal-icon', html: '🔴', iconSize: [20, 20], popupAnchor: [0, -10] });

        filtered.forEach(pandal => {
            const card = document.createElement('div');
            card.className = 'pandal-card';
            card.dataset.pandalId = pandal.id;
            card.innerHTML = `
                <div class="pandal-card-header">
                    <h3>${pandal.name}</h3>
                    <div class="add-to-plan-container">
                        <select class="day-selector">
                            <option value="Chaturthi">Chaturthi</option>
                            <option value="Panchami">Panchami</option>
                            <option value="Shashthi">Shashthi</option>
                            <option value="Saptami">Saptami</option>
                            <option value="Ashtami">Ashtami</option>
                            <option value="Navami">Navami</option>
                            <option value="Dashami">Dashami</option>
                        </select>
                        <button class="add-to-plan-btn" data-id="${pandal.id}">+</button>
                    </div>
                </div>
                <p>${pandal.description}</p>
                <div class="pandal-card-actions">
                    <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pandal.name + ', Kolkata')}" target="_blank" class="navigate-btn">Navigate</a>
                </div>
            `;

            card.querySelector('.add-to-plan-btn').addEventListener('click', handleAddToPlan);
            const marker = L.marker([pandal.lat, pandal.lng], { icon: customIcon }).addTo(leafletMap);
            marker.pandalId = pandal.id;
            marker.bindPopup(`<b>${pandal.name}</b>`);
            leafletMarkers.push(marker);

            marker.on('click', () => {
                const cardToHighlight = document.querySelector(`.pandal-card[data-pandal-id="${marker.pandalId}"]`);
                if (cardToHighlight) {
                    document.querySelectorAll('.pandal-card.highlight').forEach(c => c.classList.remove('highlight'));
                    cardToHighlight.classList.add('highlight');
                    cardToHighlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            });

            card.addEventListener('click', (e) => {
                if (!e.target.closest('.add-to-plan-container') && !e.target.closest('.pandal-card-actions')) {
                    leafletMap.flyTo([pandal.lat, pandal.lng], 15);
                    marker.openPopup();
                    document.querySelectorAll('.pandal-card.highlight').forEach(c => c.classList.remove('highlight'));
                    card.classList.add('highlight');
                }
            });
            pandalListEl.appendChild(card);
        });
    }

    function handleAddToPlan(event) {
        event.stopPropagation();
        const button = event.currentTarget;
        const pandalId = parseInt(button.dataset.id);
        const selectedDay = button.previousElementSibling.value;
        if (!myPujoPlan[selectedDay].includes(pandalId)) {
            myPujoPlan[selectedDay].push(pandalId);
            localStorage.setItem('myPujoPlan_v7', JSON.stringify(myPujoPlan));
            alert(`${allPandals.find(p=>p.id === pandalId).name} added to ${selectedDay}!`);
            updateTotalPlanCount();
            updateItineraryView();
        } else {
            alert("This pandal is already in your plan for that day.");
        }
    }

    function initItineraryPlanner() {
        const dayTabs = document.querySelectorAll('.day-tab');
        dayTabs.forEach(tab => tab.addEventListener('click', () => {
            dayTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            updateItineraryView();
        }));
        showRouteModalBtn.addEventListener('click', displayRouteInModal);
        updateItineraryView();
    }

    function updateItineraryView() {
        const activeDay = document.querySelector('.day-tab.active')?.dataset.day;
        if (!activeDay) return;
        const planContentEl = document.getElementById('day-plan-content');
        planContentEl.innerHTML = '';
        const pandalIdsForDay = myPujoPlan[activeDay];
        if (!pandalIdsForDay || pandalIdsForDay.length === 0) {
            planContentEl.innerHTML = '<div class="day-plan-empty"><p>Nothing planned for this day. Add some pandals from the Directory!</p></div>';
            return;
        }
        pandalIdsForDay.forEach(id => {
            const pandal = allPandals.find(p => p.id === id);
            if (pandal) {
                const item = document.createElement('div');
                item.className = 'plan-item-card';
                item.innerHTML = `
                    <div class="plan-item-icon"><i class="fa-solid fa-torii-gate"></i></div>
                    <div class="plan-item-details">
                        <h4>${pandal.name}</h4>
                        <p>${pandal.region}</p>
                    </div>
                    <button class="remove-from-plan-btn" data-id="${id}" data-day="${activeDay}">Remove</button>
                `;
                item.querySelector('.remove-from-plan-btn').addEventListener('click', handleRemoveFromPlan);
                planContentEl.appendChild(item);
            }
        });
    }

    function handleRemoveFromPlan(event) {
        const pandalId = parseInt(event.currentTarget.dataset.id);
        const day = event.currentTarget.dataset.day;
        myPujoPlan[day] = myPujoPlan[day].filter(id => id !== pandalId);
        localStorage.setItem('myPujoPlan_v7', JSON.stringify(myPujoPlan));
        updateTotalPlanCount();
        updateItineraryView();
    }

    function updateTotalPlanCount() {
        const total = Object.values(myPujoPlan).reduce((sum, dayArray) => sum + dayArray.length, 0);
        planCountEl.textContent = total;
    }

    function displayRouteInModal() {
        const activeDay = document.querySelector('.day-tab.active').dataset.day;
        const pandalIdsForDay = myPujoPlan[activeDay];
        if (!pandalIdsForDay || pandalIdsForDay.length < 1) {
            alert("Please add at least one pandal to a day's plan to create a route.");
            return;
        }
        mapModal.classList.add('visible');
        if (routeMap) routeMap.remove();
        routeMap = L.map('routeMapContainer').setView([22.5726, 88.3639], 12);
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png').addTo(routeMap);
        const pandalsOnRoute = pandalIdsForDay.map(id => allPandals.find(p => p.id === id)).filter(p => p);
        const waypoints = pandalsOnRoute.map(pandal => L.latLng(pandal.lat, pandal.lng));
        if (waypoints.length > 1) {
            L.Routing.control({ waypoints, routeWhileDragging: false, show: false, lineOptions: { styles: [{color: 'var(--primary-color)', opacity: 0.8, weight: 6}] } }).addTo(routeMap);
        } else if (waypoints.length === 1) {
            L.marker(waypoints[0]).addTo(routeMap);
            routeMap.setView(waypoints[0], 14);
        }
        // FIXED: Set button to loading state while fetching location
        googleMapsLink.href = '#';
        googleMapsLink.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating route link...';
        googleMapsLink.classList.add('disabled');
        updateGoogleMapsLinkWithMyLocation(pandalIdsForDay);
    }

    // FIXED: This function now correctly handles the async nature of geolocation
    function updateGoogleMapsLinkWithMyLocation(pandalIds) {
        const originalLinkText = '<i class="fa-brands fa-google"></i> Open in Google Maps for Live Traffic';
        const pandalWaypoints = pandalIds.map(id => allPandals.find(p => p.id === id)).filter(p => p);

        const setLink = (locationsString) => {
            const baseUrl = 'https://www.google.com/maps/dir/';
            googleMapsLink.href = baseUrl + locationsString;
            googleMapsLink.innerHTML = originalLinkText;
            googleMapsLink.classList.remove('disabled');
        };

        if (!navigator.geolocation) {
            alert("Geolocation is not supported. The Google Maps link will only show pandal-to-pandal routes.");
            const locationsString = pandalWaypoints.map(p => `${p.lat},${p.lng}`).join('/');
            setLink(locationsString);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                const userLocation = `${position.coords.latitude},${position.coords.longitude}`;
                const locationsString = userLocation + '/' + pandalWaypoints.map(p => `${p.lat},${p.lng}`).join('/');
                setLink(locationsString);
            },
            () => {
                alert("Could not get your location. The Google Maps link will show a route between the pandals only.");
                if (pandalWaypoints.length < 1) {
                    googleMapsLink.href = "#";
                    googleMapsLink.innerHTML = "No Pandals in Plan";
                    return;
                }
                const locationsString = pandalWaypoints.map(p => `${p.lat},${p.lng}`).join('/');
                setLink(locationsString);
            }
        );
    }

    function openPandalDetailModal(pandalId) {
        const pandal = allPandals.find(p => p.id === pandalId);
        if (!pandal) return;
        pandalDetailContent.innerHTML = `
            <img src="${pandal.image || 'https://i.imgur.com/placeholder.jpg'}" alt="${pandal.name}" class="pandal-image">
            <h2>${pandal.name}</h2>
            <div class="pandal-tags">
                ${(pandal.tags || []).map(tag => `<span>${tag}</span>`).join(' ')}
            </div>
            <h4>Theme & Concept</h4>
            <p>${pandal.theme_detail || 'Details for this pandal will be updated soon.'}</p>
            <h4>Cultural Events</h4>
            <p>${pandal.events || 'No specific events listed.'}</p>
        `;
        pandalDetailModal.classList.add('visible');
    }

    async function handleSharePlan() {
        const activeDay = document.querySelector('.day-tab.active').dataset.day;
        const pandalIdsForDay = myPujoPlan[activeDay];
        if (!pandalIdsForDay || pandalIdsForDay.length === 0) {
            alert("Your plan for this day is empty. Add some pandals to share!");
            return;
        }
        const shareCard = document.getElementById('shareCard');
        const shareCardHeading = document.getElementById('shareCardHeading');
        const shareCardList = document.getElementById('shareCardList');
        shareCardHeading.textContent = `My ${activeDay} Plan`;
        shareCardList.innerHTML = '';
        pandalIdsForDay.forEach(id => {
            const pandal = allPandals.find(p => p.id === id);
            if (pandal) {
                const item = document.createElement('div');
                item.className = 'share-card-item';
                item.innerHTML = `<div class="share-card-item-details"><h4>${pandal.name}</h4><p>${pandal.region}</p></div>`;
                shareCardList.appendChild(item);
            }
        });
        try {
            const canvas = await html2canvas(shareCard, { scale: 2 });
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            const file = new File([blob], 'my-pujo-plan.png', { type: 'image/png' });
            const shareText = `Check out my Pujo plan for ${activeDay}!`;
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: `My Pujo Plan - ${activeDay}`, text: shareText });
            } else {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.download = 'my-pujo-plan.png';
                link.click();
                URL.revokeObjectURL(link.href);
                alert("Your plan has been downloaded as an image. You can now share it!");
            }
        } catch (error) {
            console.error('Oops, something went wrong!', error);
            alert('Could not generate the shareable image. Please try again.');
        }
    }

    function initModals() {
        document.querySelectorAll('.modal-overlay').forEach(modal => {
            modal.querySelector('.modal-close-btn').addEventListener('click', () => {
                modal.classList.remove('visible');
                if (modal.id === 'mapModal' && routeMap) {
                    routeMap.remove();
                    routeMap = null;
                }
            });
        });
    }

    function displayBestPlan() {
        bestPlanContainer.innerHTML = '';
        const curatedTrails = [
            {
                day: "Panchami",
                title: "The North Kolkata Heritage Trail",
                description: "Explore the roots of Kolkata's Durga Puja. This trail takes you through some of the oldest and most traditional pandals, including a historic royal palace.",
                suggestedTime: "Evening: 5 PM - 11 PM",
                proTip: "This route is best explored on foot and by auto-rickshaw. Start from Shyambazar or Sovabazar Metro.",
                stops: [
                    { pandalName: "Bagbazar Sarbojanin", travelNote: "Start here" },
                    { pandalName: "Kumartuli Park Sarbojanin", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (10 mins)" },
                    { pandalName: "Shobhabazar Rajbari", travelNote: "<i class='fa-solid fa-car-side'></i> Auto (5 mins)" },
                    { pandalName: "Ahiritola Sarbojanin Durgotsav", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (7 mins)" },
                    { pandalName: "Maniktala Chaltabagan Lohapatty", travelNote: "<i class='fa-solid fa-car-side'></i> Auto/Bus (15 mins)" }
                ]
            },
            {
                day: "Shashthi",
                title: "South Kolkata's Artistic Titans",
                description: "Witness the pinnacle of artistic and thematic pujas. This trail features consistent award-winners known for their innovation and grandeur.",
                suggestedTime: "Evening: 6 PM - 1 AM",
                proTip: "Use the Metro (Kalighat/Jatin Das Park stations) to reach this cluster and then use autos to hop between them.",
                stops: [
                    { pandalName: "Tridhara Sammilani", travelNote: "Start near Deshapriya Park" },
                    { pandalName: "Ekdalia Evergreen Club", travelNote: "<i class='fa-solid fa-car-side'></i> Auto (10 mins)" },
                    { pandalName: "Singhi Park Sarbojanin", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (5 mins)" },
                    { pandalName: "Maddox Square", travelNote: "<i class='fa-solid fa-car-side'></i> Auto (10 mins) for the carnival vibe" },
                    { pandalName: "Suruchi Sangha", travelNote: "<i class='fa-solid fa-bus'></i> Bus/Auto (20 mins) to New Alipore" }
                ]
            },
            {
                day: "Saptami",
                title: "Central Kolkata's Grand Spectacle",
                description: "Experience the heart of the city's puja celebration, famous for brilliant lighting, massive pandals, and a vibrant atmosphere.",
                suggestedTime: "Afternoon & Evening: 4 PM - 12 AM",
                proTip: "Take the Metro to Central or M.G. Road station. This entire trail can be covered on foot.",
                stops: [
                    { pandalName: "Santosh Mitra Square", travelNote: "Start here" },
                    { pandalName: "Mohammad Ali Park", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (10 mins)" },
                    { pandalName: "College Square", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (5 mins) - famous for its reflection in the lake" }
                ]
            },
            {
                day: "Ashtami",
                title: "The Salt Lake & Dumdum Giants",
                description: "Prepare to be amazed by sheer scale and spectacle. This trail covers some of the biggest and most talked-about pujas in the city.",
                suggestedTime: "Evening: 7 PM onwards",
                proTip: "Driving is the best option here as pandals are spread out. Alternatively, hire an auto for the entire circuit.",
                stops: [
                    { pandalName: "Sreebhumi Sporting Club", travelNote: "The star attraction, start here early" },
                    { pandalName: "Dum Dum Park Tarun Sangha", travelNote: "<i class='fa-solid fa-car-side'></i> Car/Auto (15 mins)" },
                    { pandalName: "Dum Dum Park Bharat Chakra", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (5 mins)" },
                    { pandalName: "FD Block Sarbojanin, Salt Lake", travelNote: "<i class='fa-solid fa-car-side'></i> Car/Auto (10 mins)" }
                ]
            },
            {
                day: "Navami",
                title: "The Bonedi Bari Royal Trail",
                description: "Step back in time and experience Durga Puja in the historic aristocratic households of Kolkata. A truly unique and traditional experience.",
                suggestedTime: "Daytime: 11 AM - 4 PM",
                proTip: "Bonedi Baris are best visited during the day to appreciate the architecture and rituals. Most are in North Kolkata.",
                stops: [
                    { pandalName: "Sabarna Roy Choudhury Family Puja", travelNote: "Start at the oldest puja in Kolkata (Barisha)" },
                    { pandalName: "Shobhabazar Rajbari", travelNote: "<i class='fa-solid fa-bus'></i> Bus/Cab to North Kolkata" },
                    { pandalName: "Laha Bari", travelNote: "<i class='fa-solid fa-car-side'></i> Cab/Auto (10 mins)" },
                    { pandalName: "Thanthania Dutta Bari", travelNote: "<i class='fa-solid fa-person-walking'></i> Walk (15 mins)" }
                ]
            },
            {
                day: "Dashami",
                title: "The Grand Farewell (Bisorjon)",
                description: "Witness the culmination of the festival as idols are immersed in the river. A vibrant, emotional procession of devotees, dance, and traditional dhak drums.",
                suggestedTime: "Afternoon onwards: 3 PM - 9 PM",
                proTip: "Head to a popular ghat like Babughat or Ahiritola Ghat to see a continuous stream of idols arriving for immersion.",
                stops: [
                    {
                        isActivity: true,
                        title: "Idol Immersion at the Ghats",
                        region: "Hooghly River Banks",
                        travelNote: "The main event of the day",
                        navLink: "https://www.google.com/maps/search/?api=1&query=immersion+ghats+in+Kolkata"
                    }
                ]
            }
        ];

        curatedTrails.forEach(trail => {
            const trailCard = document.createElement('div');
            trailCard.className = 'itinerary-trail-card';

            let stopsHtml = '';
            trail.stops.forEach(stop => {
                if (stop.isActivity) {
                    stopsHtml += `
                        <li class="trail-stop-item">
                            <div class="stop-details">
                                <h5 class="stop-title">${stop.title}</h5>
                                <p class="stop-region">${stop.region}</p>
                            </div>
                            <div class="travel-note">${stop.travelNote}</div>
                            <a href="${stop.navLink}" target="_blank" class="navigate-btn trail-nav-btn">Find Ghats</a>
                        </li>
                    `;
                } else {
                    const pandal = allPandals.find(p => p.name === stop.pandalName);
                    if (pandal) {
                        stopsHtml += `
                            <li class="trail-stop-item">
                                <div class="stop-details">
                                    <h5 class="stop-title">${pandal.name}</h5>
                                    <p class="stop-region">${pandal.region}</p>
                                </div>
                                <div class="travel-note">${stop.travelNote}</div>
                                <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pandal.name + ', Kolkata')}" target="_blank" class="navigate-btn trail-nav-btn">Navigate</a>
                            </li>
                        `;
                    }
                }
            });

            trailCard.innerHTML = `
                <div class="trail-header">
                    <div class="trail-info">
                        <h3 class="trail-title">${trail.title}</h3>
                        <span class="trail-day">${trail.day}</span>
                    </div>
                    <p class="trail-description">${trail.description}</p>
                </div>
                <div class="trail-meta">
                    <div class="suggested-time">
                        <i class="fa-regular fa-clock"></i> ${trail.suggestedTime}
                    </div>
                    <div class="pro-tip">
                        <i class="fa-regular fa-lightbulb"></i> <b>Pro Tip:</b> ${trail.proTip}
                    </div>
                </div>
                <ul class="trail-stops-list">
                    ${stopsHtml}
                </ul>
            `;
            bestPlanContainer.appendChild(trailCard);
        });
    }

    function initEssentials() {
        document.querySelectorAll('.essential-card.interactive').forEach(card => {
            card.addEventListener('click', () => {
                const searchQuery = card.dataset.search;
                if (!searchQuery) return;
                window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQuery)}`, '_blank');
            });
        });
    }

    initializeApp();
});