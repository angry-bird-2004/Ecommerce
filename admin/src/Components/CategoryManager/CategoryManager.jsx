import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronDown, FiChevronRight, FiPlus } from 'react-icons/fi';
import { adminFetch } from '../../api';
import './CategoryManager.css';

const request = async (path, options = {}) => {
  const response = await adminFetch(path, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
};

const CategoryManager = () => {
  const [categories, setCategories] = useState([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryPurchaseMode, setNewCategoryPurchaseMode] = useState('checkout');
  const [newSubcategoryNames, setNewSubcategoryNames] = useState({});
  const [expandedNodes, setExpandedNodes] = useState({});
  const [addingSubcategoryTo, setAddingSubcategoryTo] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingSubcategory, setEditingSubcategory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadCategories = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await request('/categories');
      setCategories(data.categories);
    } catch (requestError) {
      console.error('Error fetching categories:', requestError);
      setError(requestError.message || 'Could not load categories');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const runAction = async (action) => {
    setSaving(true);
    setError('');
    try {
      const data = await action();
      if (data?.category) {
        setCategories((current) => current.some((category) => category.id === data.category.id)
          ? current.map((category) => category.id === data.category.id ? data.category : category)
          : [...current, data.category].sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        await loadCategories();
      }
      setEditingCategory(null);
      setEditingSubcategory(null);
    } catch (requestError) {
      console.error('Error managing categories:', requestError);
      setError(requestError.message || 'Could not save category changes');
    } finally {
      setSaving(false);
    }
  };

  const createCategory = (event) => {
    event.preventDefault();
    const name = newCategoryName.trim();
    if (!name) return;
    runAction(async () => {
      const data = await request('/categories', {
        method: 'POST',
        body: JSON.stringify({ name, purchaseMode: newCategoryPurchaseMode }),
      });
      setNewCategoryName('');
      setNewCategoryPurchaseMode('checkout');
      return data;
    });
  };

  const saveCategory = (event) => {
    event.preventDefault();
    runAction(() => request(`/categories/${editingCategory.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: editingCategory.name,
        purchaseMode: editingCategory.purchaseMode,
      }),
    }));
  };

  const deleteCategory = (category) => {
    if (!window.confirm(`Delete "${category.name}"? Categories with products cannot be deleted.`)) return;
    runAction(() => request(`/categories/${category.id}`, { method: 'DELETE' }));
  };

  const createSubcategory = (event, category, parentId = '') => {
    event.preventDefault();
    const key = parentId || category.id;
    const name = (newSubcategoryNames[key] || '').trim();
    if (!name) return;
    setExpandedNodes((current) => ({ ...current, [key]: true }));
    runAction(async () => {
      const data = await request(`/categories/${category.id}/subcategories`, {
        method: 'POST',
        body: JSON.stringify({ name, parentId }),
      });
      setNewSubcategoryNames((current) => ({ ...current, [key]: '' }));
      setAddingSubcategoryTo('');
      return data;
    });
  };

  const saveSubcategory = (event, category) => {
    event.preventDefault();
    runAction(() => request(
      `/categories/${category.id}/subcategories/${editingSubcategory.id}`,
      { method: 'PUT', body: JSON.stringify({ name: editingSubcategory.name }) }
    ));
  };

  const deleteSubcategory = (category, subcategory) => {
    if (!window.confirm(`Delete "${subcategory.name}" and its nested subcategories? Branches containing products cannot be deleted.`)) return;
    runAction(() => request(
      `/categories/${category.id}/subcategories/${subcategory.id}`,
      { method: 'DELETE' }
    ));
  };

  const toggleNode = (nodeId) => {
    setExpandedNodes((current) => ({ ...current, [nodeId]: !current[nodeId] }));
  };

  const renderSubcategories = (subcategories, category) => subcategories.map((subcategory) => {
    const hasChildren = Boolean(subcategory.subcategories?.length);
    const expanded = Boolean(expandedNodes[subcategory.id]);
    const addingChild = addingSubcategoryTo === subcategory.id;
    return (
    <li key={subcategory.id}>
      <div className="subcategory-row">
        <div className="subcategory-title">
          {hasChildren ? (
            <button
              type="button"
              className="subcategory-toggle"
              aria-label={`${expanded ? 'Collapse' : 'Expand'} ${subcategory.name}`}
              aria-expanded={expanded}
              onClick={() => toggleNode(subcategory.id)}
            >
              {expanded ? <FiChevronDown aria-hidden="true" /> : <FiChevronRight aria-hidden="true" />}
            </button>
          ) : <span className="subcategory-toggle-placeholder" />}
          <span>{subcategory.name}</span>
        </div>
        {editingSubcategory?.id === subcategory.id ? (
          <form onSubmit={(event) => saveSubcategory(event, category)}>
            <input
              value={editingSubcategory.name}
              onChange={(event) => setEditingSubcategory({ ...editingSubcategory, name: event.target.value })}
              maxLength="80"
              aria-label="Subcategory name"
              required
            />
            <button type="submit" disabled={saving}>Save</button>
            <button type="button" onClick={() => setEditingSubcategory(null)} disabled={saving}>Cancel</button>
          </form>
        ) : (
          <div className="subcategory-actions">
              <button
                type="button"
                onClick={() => {
                  setAddingSubcategoryTo((current) => current === subcategory.id ? '' : subcategory.id);
                  setExpandedNodes((current) => ({ ...current, [subcategory.id]: true }));
                }}
                aria-expanded={addingChild}
              >
                <FiPlus aria-hidden="true" /> Add child
              </button>
              <button
                type="button"
                onClick={() => setEditingSubcategory({ id: subcategory.id, name: subcategory.name })}
              >
                Rename
              </button>
              <button
                type="button"
                className="category-delete-button"
                onClick={() => deleteSubcategory(category, subcategory)}
                disabled={saving}
              >
                Delete
              </button>
          </div>
        )}
      </div>
      {addingChild && (
        <form className="subcategory-inline-create-form" onSubmit={(event) =>
          createSubcategory(event, category, subcategory.id)
        }>
          <label htmlFor={`subcategory-${subcategory.id}`}>Add child under {subcategory.name}</label>
          <input
            id={`subcategory-${subcategory.id}`}
            value={newSubcategoryNames[subcategory.id] || ''}
            onChange={(event) => setNewSubcategoryNames((current) => ({
              ...current,
              [subcategory.id]: event.target.value,
            }))}
            maxLength="80"
            placeholder="Subcategory name"
            required
          />
          <button type="submit" disabled={saving}>Add</button>
          <button type="button" onClick={() => setAddingSubcategoryTo('')} disabled={saving}>Cancel</button>
        </form>
      )}
      {expanded && hasChildren && (
        <ul className="subcategory-list nested-subcategory-list" aria-label={`${subcategory.name} subcategories`}>
          {renderSubcategories(subcategory.subcategories, category)}
        </ul>
      )}
    </li>
    );
  });

  return (
    <main className="category-manager">
      <header>
        <h1>Categories</h1>
        <p>Organize products, choose how buyers purchase each category, and add optional subcategories.</p>
      </header>

      {error && <p className="category-manager-error" role="alert">{error}</p>}

      <form className="category-create-form" onSubmit={createCategory}>
        <label htmlFor="new-category">New category</label>
        <div>
          <input
            id="new-category"
            value={newCategoryName}
            onChange={(event) => setNewCategoryName(event.target.value)}
            maxLength="80"
            placeholder="For example, Cars"
            required
          />
          <select
            value={newCategoryPurchaseMode}
            onChange={(event) => setNewCategoryPurchaseMode(event.target.value)}
            aria-label="Purchase flow for new category"
          >
            <option value="checkout">Direct checkout</option>
            <option value="inquiry">Contact first</option>
          </select>
          <button type="submit" disabled={saving}>Add category</button>
        </div>
        <p className="category-manager-message">
          Use contact-first for listings like vehicles or animals that need a conversation before purchase.
        </p>
      </form>

      {loading ? (
        <p className="category-manager-message">Loading categories…</p>
      ) : categories.length ? (
        <div className="category-manager-list">
          {categories.map((category) => (
            <section className="category-card" key={category.id}>
              {editingCategory?.id === category.id ? (
                <form className="category-edit-form" onSubmit={saveCategory}>
                  <input
                    value={editingCategory.name}
                    onChange={(event) => setEditingCategory({ ...editingCategory, name: event.target.value })}
                    maxLength="80"
                    aria-label="Category name"
                    required
                  />
                  <select
                    value={editingCategory.purchaseMode}
                    onChange={(event) => setEditingCategory({
                      ...editingCategory,
                      purchaseMode: event.target.value,
                    })}
                    aria-label="Purchase flow"
                  >
                    <option value="checkout">Direct checkout</option>
                    <option value="inquiry">Contact first</option>
                  </select>
                  <button type="submit" disabled={saving}>Save</button>
                  <button type="button" onClick={() => setEditingCategory(null)} disabled={saving}>Cancel</button>
                </form>
              ) : (
                <div className="category-card-heading">
                  <div className="category-title">
                    <h2>{category.name}</h2>
                    <span className={`category-purchase-mode ${category.purchaseMode === 'inquiry' ? 'inquiry' : ''}`}>
                      {category.purchaseMode === 'inquiry' ? 'Contact first' : 'Direct checkout'}
                    </span>
                    <Link
                      className="category-products-link"
                      to={`/listproduct?category=${encodeURIComponent(category.slug)}`}
                    >
                      Manage products
                    </Link>
                  </div>
                  <div>
                    <button type="button" onClick={() => setEditingCategory({
                      id: category.id,
                      name: category.name,
                      purchaseMode: category.purchaseMode || 'checkout',
                    })}>
                      Rename
                    </button>
                    <button type="button" className="category-delete-button" onClick={() => deleteCategory(category)} disabled={saving}>
                      Delete
                    </button>
                  </div>
                </div>
              )}

              <div className="category-tree-heading">
                <h3>Category tree</h3>
                <span>{category.subcategories.length} top-level {category.subcategories.length === 1 ? 'item' : 'items'}</span>
              </div>
              {category.subcategories.length ? (
                <>
                  <div className="category-tree-root">
                    <div className="subcategory-title">
                      {category.subcategories.length > 0 ? (
                        <button
                          type="button"
                          className="subcategory-toggle"
                          aria-label={`${expandedNodes[category.id] ? 'Collapse' : 'Expand'} ${category.name}`}
                          aria-expanded={Boolean(expandedNodes[category.id])}
                          onClick={() => toggleNode(category.id)}
                        >
                          {expandedNodes[category.id]
                            ? <FiChevronDown aria-hidden="true" />
                            : <FiChevronRight aria-hidden="true" />}
                        </button>
                      ) : <span className="subcategory-toggle-placeholder" />}
                      <strong>{category.name}</strong>
                      <span className="category-tree-root-label">Root category</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSubcategoryTo((current) => current === category.id ? '' : category.id);
                        setExpandedNodes((current) => ({ ...current, [category.id]: true }));
                      }}
                      aria-expanded={addingSubcategoryTo === category.id}
                    >
                      <FiPlus aria-hidden="true" /> Add child
                    </button>
                  </div>
                  {addingSubcategoryTo === category.id && (
                    <form className="subcategory-inline-create-form" onSubmit={(event) => createSubcategory(event, category)}>
                      <label htmlFor={`subcategory-${category.id}`}>Add a subcategory under {category.name}</label>
                      <input
                        id={`subcategory-${category.id}`}
                        value={newSubcategoryNames[category.id] || ''}
                        onChange={(event) => setNewSubcategoryNames((current) => ({
                          ...current,
                          [category.id]: event.target.value,
                        }))}
                        maxLength="80"
                        placeholder="Subcategory name"
                        required
                      />
                      <button type="submit" disabled={saving}>Add</button>
                      <button type="button" onClick={() => setAddingSubcategoryTo('')} disabled={saving}>Cancel</button>
                    </form>
                  )}
                  {expandedNodes[category.id] && (
                    <ul className="subcategory-list category-tree-list" aria-label={`${category.name} subcategories`}>
                      {renderSubcategories(category.subcategories, category)}
                    </ul>
                  )}
                </>
              ) : (
                <div className="category-tree-empty">
                  <p>No subcategories yet.</p>
                  {addingSubcategoryTo === category.id ? (
                    <form className="subcategory-inline-create-form" onSubmit={(event) => createSubcategory(event, category)}>
                      <label htmlFor={`subcategory-${category.id}`}>Add a subcategory under {category.name}</label>
                      <input
                        id={`subcategory-${category.id}`}
                        value={newSubcategoryNames[category.id] || ''}
                        onChange={(event) => setNewSubcategoryNames((current) => ({
                          ...current,
                          [category.id]: event.target.value,
                        }))}
                        maxLength="80"
                        placeholder="Subcategory name"
                        required
                      />
                      <button type="submit" disabled={saving}>Add</button>
                      <button type="button" onClick={() => setAddingSubcategoryTo('')} disabled={saving}>Cancel</button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingSubcategoryTo(category.id)}
                    >
                      <FiPlus aria-hidden="true" /> Add first subcategory
                    </button>
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      ) : (
        <p className="category-manager-message">No categories yet. Add one above.</p>
      )}
    </main>
  );
};

export default CategoryManager;
