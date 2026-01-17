const app = (() => {
    // --- STATE ---
    const state = {
        products: [],
        filtered: [],
        cart: JSON.parse(localStorage.getItem('cart')) || [],
        theme: localStorage.getItem('theme') || 'light',
        filters: { 
            search: '', 
            minPrice: 0,
            maxPrice: 5000, 
            category: new Set(), 
            sort: 'default' 
        },
        limit: 20
    };

    // --- DOM ELEMENTS ---
    const dom = {
        grid: document.getElementById('productGrid'),
        resultCount: document.getElementById('resultCount'),
        searchInput: document.getElementById('searchInput'),
        
        // Dual Slider Elements
        minRange: document.getElementById('minRange'),
        maxRange: document.getElementById('maxRange'),
        minInput: document.getElementById('minInput'),
        maxInput: document.getElementById('maxInput'),
        sliderTrack: document.getElementById('sliderTrack'),

        sortSelect: document.getElementById('sortSelect'),
        catList: document.getElementById('categoryList'),
        loadMoreBtn: document.querySelector('#loadMore button'),
        themeToggle: document.getElementById('themeToggle'),
        
        // Cart Elements
        cartBtn: document.getElementById('cartToggle'),
        cartOverlay: document.getElementById('cartOverlay'),
        cartDrawer: document.getElementById('cartDrawer'),
        closeCart: document.getElementById('closeCart'),
        cartItems: document.getElementById('cartItems'),
        cartTotal: document.getElementById('cartTotal'),
        cartCount: document.getElementById('cartCount'),
        toast: document.getElementById('toast')
    };

    // --- INIT ---
    const init = async () => {
        applyTheme(state.theme);
        updateCartUI();
        await fetchProducts();
        setupEvents();
    };

    // --- DATA FETCHING (Simulate 1000 Items) ---
    const fetchProducts = async () => {
        try {
            const res = await fetch('https://dummyjson.com/products?limit=100');
            const data = await res.json();
            const realProducts = data.products;

            // Duplicate to reach 1000
            let simulatedData = [];
            while (simulatedData.length < 1000) {
                simulatedData = [...simulatedData, ...realProducts];
            }

            // Slice to 1000 and Remap IDs (Crucial for Cart)
            state.products = simulatedData.slice(0, 1000).map((product, index) => ({
                ...product,
                id: index + 1 // Ensure unique ID
            }));

            // DYNAMIC PRICE: Find max price in data and update sliders
            const maxPrice = Math.max(...state.products.map(p => p.price));
            state.filters.maxPrice = maxPrice;
            dom.minRange.max = maxPrice;
            dom.maxRange.max = maxPrice;
            dom.maxRange.value = maxPrice;
            dom.maxInput.value = maxPrice;
            updateSliderUI();

            // Initial Filter
            state.filtered = state.products;
            renderCategories();
            applyFilters();
            
        } catch (err) {
            console.error(err);
            dom.grid.innerHTML = '<div class="error">Failed to load data. Please reload.</div>';
        }
    };

    // --- RENDERING ---
    const renderProducts = () => {
        const toShow = state.filtered.slice(0, state.limit);
        dom.resultCount.textContent = `${toShow.length} of ${state.filtered.length} Results`;
        
        dom.grid.innerHTML = toShow.map((p, i) => {
            const discount = Math.round(p.discountPercentage);
            const oldPrice = ((p.price * 100) / (100 - discount)).toFixed(0);
            
            return `
            <div class="card" style="animation-delay: ${i * 30}ms">
                <div class="card-img">
                    <span class="discount-badge">-${discount}% OFF</span>
                    <img src="${p.thumbnail}" alt="${p.title}" loading="lazy">
                </div>
                <div class="card-body">
                    <div class="card-cat">${p.category}</div>
                    <div class="card-title">${p.title}</div>
                    <div class="card-price">
                        <span class="current-price">$${p.price}</span>
                        <span class="old-price">$${oldPrice}</span>
                    </div>
                    <button class="btn btn-primary btn-block" style="margin-top:1rem" onclick="app.addToCart(${p.id})">
                        Add to Cart
                    </button>
                </div>
            </div>`;
        }).join('');
        
        // Hide Load More if all items shown
        dom.loadMoreBtn.parentElement.style.display = state.limit >= state.filtered.length ? 'none' : 'block';
    };

    const renderCategories = () => {
        const cats = [...new Set(state.products.map(p => p.category))].sort();
        dom.catList.innerHTML = cats.map(c => `
            <label>
                <input type="checkbox" value="${c}" onchange="app.toggleCat(this)"> 
                ${c.replace('-', ' ')}
            </label>
        `).join('');
    };

    // --- FILTER LOGIC ---
    const applyFilters = () => {
        let res = state.products.filter(p => {
            const matchSearch = p.title.toLowerCase().includes(state.filters.search.toLowerCase());
            // Filter by BOTH Min and Max
            const matchPrice = p.price >= state.filters.minPrice && p.price <= state.filters.maxPrice;
            const matchCat = state.filters.category.size === 0 || state.filters.category.has(p.category);
            return matchSearch && matchPrice && matchCat;
        });

        // Sort
        const s = state.filters.sort;
        if(s === 'low') res.sort((a,b) => a.price - b.price);
        if(s === 'high') res.sort((a,b) => b.price - a.price);
        if(s === 'rating') res.sort((a,b) => b.rating - a.rating);

        state.filtered = res;
        state.limit = 20; // Reset pagination
        renderProducts();
    };

    // --- DUAL SLIDER LOGIC ---
    const handleSlider = (e) => {
        let minVal = parseInt(dom.minRange.value);
        let maxVal = parseInt(dom.maxRange.value);
        const gap = 100; // Minimum gap between handles

        if (maxVal - minVal < gap) {
            if (e.target === dom.minRange) dom.minRange.value = maxVal - gap;
            else dom.maxRange.value = minVal + gap;
        }
        
        updateSliderUI();
        state.filters.minPrice = parseInt(dom.minRange.value);
        state.filters.maxPrice = parseInt(dom.maxRange.value);
        dom.minInput.value = state.filters.minPrice;
        dom.maxInput.value = state.filters.maxPrice;
        applyFilters();
    };

    const handleInput = () => {
        let min = parseInt(dom.minInput.value);
        let max = parseInt(dom.maxInput.value);
        const maxLimit = parseInt(dom.maxRange.max);

        if(min < 0) min = 0;
        if(max > maxLimit) max = maxLimit;
        if(min > max) { let temp = min; min = max; max = temp; }

        dom.minRange.value = min;
        dom.maxRange.value = max;
        
        state.filters.minPrice = min;
        state.filters.maxPrice = max;
        
        updateSliderUI();
        applyFilters();
    };

    const updateSliderUI = () => {
        const percent1 = (dom.minRange.value / dom.maxRange.max) * 100;
        const percent2 = (dom.maxRange.value / dom.maxRange.max) * 100;
        dom.sliderTrack.style.background = `linear-gradient(to right, #e5e7eb ${percent1}%, var(--primary) ${percent1}%, var(--primary) ${percent2}%, #e5e7eb ${percent2}%)`;
    };

    // --- CART LOGIC ---
    const addToCart = (id) => {
        const item = state.products.find(p => p.id === id);
        const exist = state.cart.find(c => c.id === id);
        if(exist) exist.qty++;
        else state.cart.push({...item, qty: 1});
        saveCart();
        showToast(`Added ${item.title}`);
    };

    const updateQty = (id, change) => {
        const item = state.cart.find(c => c.id === id);
        if(!item) return;
        item.qty += change;
        if(item.qty < 1) state.cart = state.cart.filter(c => c.id !== id);
        saveCart();
    };

    const saveCart = () => {
        localStorage.setItem('cart', JSON.stringify(state.cart));
        updateCartUI();
    };

    const updateCartUI = () => {
        dom.cartCount.textContent = state.cart.reduce((a,c) => a + c.qty, 0);
        if(state.cart.length === 0) {
            dom.cartItems.innerHTML = '<div class="empty-cart"><p>Cart is empty</p></div>';
            dom.cartTotal.textContent = '$0.00';
            return;
        }
        dom.cartItems.innerHTML = state.cart.map(c => `
            <div class="cart-item">
                <img src="${c.thumbnail}">
                <div class="item-details">
                    <h4>${c.title}</h4>
                    <div>$${c.price}</div>
                    <div class="qty-controls">
                        <button class="qty-btn" onclick="app.updateQty(${c.id}, -1)">-</button>
                        <span>${c.qty}</span>
                        <button class="qty-btn" onclick="app.updateQty(${c.id}, 1)">+</button>
                    </div>
                </div>
            </div>
        `).join('');
        const total = state.cart.reduce((a,c) => a + (c.price * c.qty), 0);
        dom.cartTotal.textContent = `$${total.toFixed(2)}`;
    };

    // --- EVENT LISTENERS ---
    const setupEvents = () => {
        let timer;
        dom.searchInput.addEventListener('input', e => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                state.filters.search = e.target.value;
                applyFilters();
            }, 300);
        });

        // Dual Slider Events
        dom.minRange.addEventListener('input', handleSlider);
        dom.maxRange.addEventListener('input', handleSlider);
        dom.minInput.addEventListener('change', handleInput);
        dom.maxInput.addEventListener('change', handleInput);

        dom.sortSelect.addEventListener('change', e => {
            state.filters.sort = e.target.value;
            applyFilters();
        });

        dom.loadMoreBtn.addEventListener('click', () => {
            state.limit += 20;
            renderProducts();
        });

        dom.themeToggle.addEventListener('click', () => {
            state.theme = state.theme === 'light' ? 'dark' : 'light';
            applyTheme(state.theme);
        });

        dom.cartBtn.addEventListener('click', () => {
            dom.cartDrawer.classList.add('open');
            dom.cartOverlay.classList.add('open');
        });
        [dom.closeCart, dom.cartOverlay].forEach(el => 
            el.addEventListener('click', () => {
                dom.cartDrawer.classList.remove('open');
                dom.cartOverlay.classList.remove('open');
            })
        );
    };

    const toggleCat = (checkbox) => {
        if(checkbox.checked) state.filters.category.add(checkbox.value);
        else state.filters.category.delete(checkbox.value);
        applyFilters();
    };

    const applyTheme = (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
        dom.themeToggle.innerHTML = theme === 'light' ? '<i class="fa-solid fa-moon"></i>' : '<i class="fa-solid fa-sun"></i>';
    };

    const showToast = (msg) => {
        dom.toast.textContent = msg;
        dom.toast.classList.add('show');
        setTimeout(() => dom.toast.classList.remove('show'), 3000);
    };

    return { init, addToCart, updateQty, toggleCat };
})();

app.init();