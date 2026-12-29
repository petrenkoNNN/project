const PAGE_SIZE = 20;
const POST_PARAMS = { include: 'user' };
const COMMENTS_PARAMS = { include: 'user', sort: 'created_at' };
const UNKNOWN_AUTHOR = 'Неизвестный автор';
const USER_STATUSES = { active: 'Активен', inactive: 'Неактивен' };

let user = JSON.parse(localStorage.getItem('user'));

const message = document.querySelector('.message');
const profile = document.querySelector('.profile');
const main = document.querySelector('.main');

const feed = document.querySelector('.feed');
const feedList = document.querySelector('.feed-list');
const feedLoading = document.querySelector('.feed-loading');
const feedEmpty = document.querySelector('.feed-empty');
const filters = document.querySelector('.filters');
const authorSelect = document.querySelector('.filters-author');
const pagination = document.querySelector('.pagination');
const paginationPages = document.querySelector('.pagination-pages');

const usersSection = document.querySelector('.users');
const usersList = document.querySelector('.users-list');
const usersLoading = document.querySelector('.users-loading');

const postPage = document.querySelector('.post-page');
const postContent = document.querySelector('.post-page-content');
const postLoading = document.querySelector('.post-page-loading');
const commentsList = document.querySelector('.comments');

const userModal = document.querySelector('.modal-user');
const postModal = document.querySelector('.modal-post');
const tokenModal = document.querySelector('.modal-token');

const postTemplate = document.querySelector('.post-template');
const userTemplate = document.querySelector('.user-template');
const commentTemplate = document.querySelector('.comment-template');
const pageTemplate = document.querySelector('.page-template');

const formatDate = (date) => new Date(date).toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
});

const getLikes = () => JSON.parse(localStorage.getItem('likes')) ?? [];

const toggleLike = (button) => {
    const { id } = button.dataset;
    const likes = getLikes();
    const isLiked = likes.includes(id);
    const updated = isLiked ? likes.filter((item) => item !== id) : likes.concat(id);
    localStorage.setItem('likes', JSON.stringify(updated));
    button.classList.toggle('like-active', !isLiked);
};

const renderProfile = () => {
    if (!user) return;
    const { name } = user;
    profile.querySelector('.profile-avatar').textContent = name[0].toUpperCase();
    profile.querySelector('.profile-name').textContent = name;
    profile.style.display = '';
};

const loadUsers = () => {
    usersLoading.style.display = '';
    return getAll('/users')
        .then((users) => {
            const sorted = users.toSorted((a, b) => a.name.localeCompare(b.name));
            const cards = sorted.map(({ name, email, status }) => {
                const card = userTemplate.content.firstElementChild.cloneNode(true);
                const statusBadge = card.querySelector('.user-status');
                card.querySelector('.user-name').textContent = name;
                card.querySelector('.user-email').textContent = email;
                statusBadge.textContent = USER_STATUSES[status];
                statusBadge.classList.add(`badge-${status}`);
                return card;
            });

            const [placeholder] = authorSelect.options;
            const selected = authorSelect.value;
            const options = sorted.reduce((fragment, { id, name }) => {
                fragment.append(new Option(name, id));
                return fragment;
            }, document.createDocumentFragment());

            usersList.replaceChildren(...cards);
            authorSelect.replaceChildren(placeholder, options);
            authorSelect.value = selected;
        })
        .catch((error) => {
            message.textContent = getErrorText(error);
            message.style.display = '';
        })
        .finally(() => {
            usersLoading.style.display = 'none';
        });
};

const renderPagination = (page, total) => {
    const numbers = Array.from({ length: total }, (_, index) => index + 1)
        .filter((number) => number === 1 || number === total || Math.abs(number - page) <= 2);
    const buttons = numbers.map((number) => {
        const button = pageTemplate.content.firstElementChild.cloneNode(true);
        button.textContent = number;
        button.classList.toggle('pagination-page-active', number === page);
        return button;
    });

    paginationPages.replaceChildren(...buttons);
    pagination.querySelector('.pagination-prev').disabled = page === 1;
    pagination.querySelector('.pagination-next').disabled = page === total;
    pagination.style.display = total > 1 ? '' : 'none';
};

const loadPosts = () => {
    const { sort, status, user_id: userId } = Object.fromEntries(new FormData(filters));
    const page = +pagination.dataset.page;
    const params = new URLSearchParams({
        ...POST_PARAMS,
        sort,
        'page[size]': PAGE_SIZE,
        'page[number]': page,
    });
    if (status) params.append('filter[status]', status);
    if (userId) params.append('filter[user_id]', userId);
    feedList.replaceChildren();
    feedEmpty.style.display = 'none';
    feedLoading.style.display = '';
    pagination.style.display = 'none';

    return api.get('/posts', { params })
        .then(({ data: { data, meta } }) => {
            const likes = getLikes();
            const cards = data.map(({ id, title, body, status: postStatus, created_at: createdAt, user: author }) => {
                const card = postTemplate.content.firstElementChild.cloneNode(true);
                const name = author?.name ?? UNKNOWN_AUTHOR;
                const likeButton = card.querySelector('.like');
                card.querySelector('.post-avatar').textContent = name[0].toUpperCase();
                card.querySelector('.post-author').textContent = name;
                card.querySelector('.post-date').textContent = formatDate(createdAt);
                card.querySelector('.post-title').textContent = title;
                card.querySelector('.post-body').textContent = body;
                card.querySelector('.post-link').href = `#post/${id}`;
                card.querySelector('.badge-draft').style.display = postStatus === 'draft' ? '' : 'none';
                likeButton.dataset.id = id;
                likeButton.classList.toggle('like-active', likes.includes(id));
                return card;
            });

            feedList.replaceChildren(...cards);
            feedEmpty.style.display = data.length ? 'none' : '';
            renderPagination(page, Math.ceil(meta.total / PAGE_SIZE));
        })
        .catch((error) => {
            message.textContent = getErrorText(error);
            message.style.display = '';
        })
        .finally(() => {
            feedLoading.style.display = 'none';
        });
};

const openPage = (page) => {
    pagination.dataset.page = page;
    window.scrollTo({ top: 0 });
    loadPosts();
};

const loadPost = (id) => {
    postContent.style.display = 'none';
    postLoading.style.display = '';

    Promise.all([
        api.get(`/posts/${id}`, { params: POST_PARAMS }),
        getAll('/comments', { ...COMMENTS_PARAMS, 'filter[post_id]': id }),
    ])
        .then(([{ data }, comments]) => {
            const { title, body, status, created_at: createdAt, user: author } = data;
            const { name = UNKNOWN_AUTHOR, email = '', status: authorStatus } = author ?? {};
            const statusText = USER_STATUSES[authorStatus] ?? '';
            const likeButton = postContent.querySelector('.like');

            postContent.querySelector('.post-page-title').textContent = title;
            postContent.querySelector('.post-page-date').textContent = formatDate(createdAt);
            postContent.querySelector('.post-page-body').textContent = body;
            postContent.querySelector('.badge-draft').style.display = status === 'draft' ? '' : 'none';
            likeButton.dataset.id = id;
            likeButton.classList.toggle('like-active', getLikes().includes(id));

            postContent.querySelector('.author-name').textContent = name;
            postContent.querySelector('.author-email').textContent = email;
            postContent.querySelector('.author-status').textContent = statusText;

            const commentItems = comments.map(({ body: commentBody, user: commentAuthor }) => {
                const item = commentTemplate.content.firstElementChild.cloneNode(true);
                item.querySelector('.comment-author').textContent = commentAuthor?.name ?? UNKNOWN_AUTHOR;;
                item.querySelector('.comment-body').textContent = commentBody;
                return item;
            });

            postContent.querySelector('.comments-count').textContent = comments.length;
            commentsList.replaceChildren(...commentItems);
            postContent.querySelector('.comments-empty').style.display = comments.length ? 'none' : '';
            postContent.style.display = '';
        })
        .catch((error) => {
            message.textContent = getErrorText(error);
            message.style.display = '';
        })
        .finally(() => {
            postLoading.style.display = 'none';
        });
};

const route = () => {
    const [page, id] = location.hash.slice(1).split('/');
    const isUsers = page === 'users';
    const isPost = page === 'post' && !!id;
    const isFeed = !(isUsers || isPost);

    message.style.display = 'none';
    usersSection.style.display = isUsers ? '' : 'none';
    postPage.style.display = isPost ? '' : 'none';
    feed.style.display = isFeed ? '' : 'none';
    document.querySelector('.nav-link-users').classList.toggle('nav-link-active', isUsers);
    document.querySelector('.nav-link-posts').classList.toggle('nav-link-active', isFeed);
    window.scrollTo({ top: 0 });

    if (isUsers) return;
    if (isPost) {
        loadPost(id);
        return;
    }
    loadPosts();
};

document.body.addEventListener('click', ({ target }) => {
    if (target.classList.contains('modal') || target.classList.contains('modal-close')) {
        target.closest('.modal').style.display = 'none';
        return;
    }

    if (target.closest('.open-token-modal')) {
        tokenModal.querySelector('.error').style.display = 'none';
        tokenModal.style.display = '';
        return;
    }

    const isUserButton = target.closest('.open-user-modal');
    const isPostButton = target.closest('.open-post-modal');
    if (!(isUserButton || isPostButton)) return;

    if (!getToken()) {
        tokenModal.querySelector('.error').style.display = 'none';
        tokenModal.style.display = '';
        return;
    }
    if (isPostButton && user) {
        postModal.querySelector('.error').style.display = 'none';
        postModal.style.display = '';
        return;
    }
    userModal.querySelector('.error').style.display = 'none';
    userModal.style.display = '';
});

document.body.addEventListener('submit', (event) => {
    event.preventDefault();
    const { target } = event;
    const button = target.querySelector('[type="submit"]');
    const errorText = target.querySelector('.error');
    const values = Object.fromEntries(new FormData(target));

    button.disabled = true;
    errorText.style.display = 'none';

    let request = null;

    if (target.matches('.user-form')) {
        request = api.post('/users', values).then(({ data }) => {
            user = data;
            localStorage.setItem('user', JSON.stringify(user));
            renderProfile();
            loadUsers();
        });
    } else if (target.matches('.post-form')) {
        request = api.post('/posts', { ...values, user_id: user.id }).then(({ data: { id } }) => {
            location.hash = `post/${id}`;
        });
    } else if (target.matches('.token-form')) {
        const previous = getToken();
        saveToken(values.token.trim());
        request = api.get('/access-tokens')
            .catch((error) => {
                if (error.response?.status === 403) return;
                if (previous) saveToken(previous);
                else removeToken();
                throw error;
            })
            .then(() => {
                message.style.display = 'none';
                loadUsers();
                route();
            });
    }

    if (!request) {
        button.disabled = false;
        return;
    }

    request
        .then(() => {
            target.reset();
            target.closest('.modal').style.display = 'none';
        })
        .catch((error) => {
            errorText.textContent = getErrorText(error);
            errorText.style.display = '';
        })
        .finally(() => {
            button.disabled = false;
        });
});

main.addEventListener('click', ({ target }) => {
    const button = target.closest('.like');
    if (!button) return;
    toggleLike(button);
});

filters.addEventListener('change', () => openPage(1));

pagination.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    const page = +pagination.dataset.page;
    if (button.matches('.pagination-prev')) {
        openPage(page - 1);
        return;
    }
    if (button.matches('.pagination-next')) {
        openPage(page + 1);
        return;
    }
    openPage(+button.textContent);
});

window.addEventListener('hashchange', route);

renderProfile();
loadUsers();
route();